"use server";

import { dbError } from "@/lib/db-error";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import {
  cardPurchaseSchema,
  debtSchema,
  debtEditSchema,
  debtPaymentSchema,
} from "@/lib/validations/debt";

export interface DebtActionResult {
  success: boolean;
  error?: string;
  debtId?: string;
  paymentId?: string;
  purchaseId?: string;
}

/**
 * Crea una deuda para el titular activo. `saldo_pendiente` arranca igual a
 * `monto_inicial` — no hay abonos previos porque la deuda recién se crea
 * aquí; a partir de ahí, `saldo_pendiente` solo lo toca el trigger
 * `on_debt_payment_change` (0005_debt_trigger.sql), nunca este action ni el
 * cliente.
 */
export async function createDebt(formData: FormData): Promise<DebtActionResult> {
  const parsed = debtSchema.safeParse({
    acreedor: formData.get("acreedor"),
    descripcion: formData.get("descripcion") ?? "",
    montoInicial: formData.get("montoInicial"),
    fechaInicio: formData.get("fechaInicio"),
    fechaVencimiento: formData.get("fechaVencimiento") ?? "",
    cuotaPactada: formData.get("cuotaPactada") ?? "",
    frecuencia: formData.get("frecuencia") ?? "",
    esTarjeta: formData.get("esTarjeta") === "1",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const {
    acreedor,
    descripcion,
    montoInicial,
    fechaInicio,
    fechaVencimiento,
    cuotaPactada,
    frecuencia,
    esTarjeta,
  } = parsed.data;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data: inserted, error } = await supabase
    .from("debt")
    .insert({
      titular_id: titular.id,
      acreedor,
      descripcion: descripcion || null,
      monto_inicial: montoInicial,
      saldo_pendiente: montoInicial,
      fecha_inicio: fechaInicio,
      fecha_vencimiento: fechaVencimiento || null,
      cuota_pactada: cuotaPactada ?? null,
      frecuencia: frecuencia || null,
      es_tarjeta: esTarjeta,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }

  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId: inserted.id };
}

/**
 * Registra un abono. El saldo pendiente de la deuda nunca se decrementa
 * aquí — lo hace el trigger de base de datos al insertar en `debt_payment`,
 * de forma atómica (regla de CLAUDE.md: "el saldo se calcula siempre en
 * backend, nunca en el frontend ni a mano").
 */
export async function registerDebtPayment(
  debtId: string,
  formData: FormData
): Promise<DebtActionResult> {
  const parsed = debtPaymentSchema.safeParse({
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  // La deuda debe pertenecer al titular activo — no se confía en que el
  // cliente solo ofrezca deudas válidas (mismo criterio que createTransaction).
  const { data: debt, error: debtError } = await supabase
    .from("debt")
    .select("id")
    .eq("id", debtId)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (debtError || !debt) {
    return { success: false, error: "La deuda seleccionada no es válida." };
  }

  const { data: inserted, error } = await supabase
    .from("debt_payment")
    .insert({ debt_id: debtId, monto: parsed.data.monto, fecha: parsed.data.fecha })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }

  revalidatePath(`/deudas/${debtId}`);
  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId, paymentId: inserted.id };
}

/**
 * Edita un abono (R6.2): monto y fecha. El trigger de la base recalcula el
 * saldo por diferencia (rechaza si quedaría negativo), actualiza el
 * movimiento de gasto generado y deja el cambio en audit_log — todo en la
 * misma transacción del UPDATE (0014).
 */
export async function updateDebtPayment(
  paymentId: string,
  debtId: string,
  formData: FormData
): Promise<DebtActionResult> {
  const parsed = debtPaymentSchema.safeParse({
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data: debt } = await supabase
    .from("debt")
    .select("id")
    .eq("id", debtId)
    .eq("titular_id", titular.id)
    .maybeSingle();
  if (!debt) {
    return { success: false, error: "La deuda seleccionada no es válida." };
  }

  const { data, error } = await supabase
    .from("debt_payment")
    .update({ monto: parsed.data.monto, fecha: parsed.data.fecha })
    .eq("id", paymentId)
    .eq("debt_id", debtId)
    .eq("estado", "activo")
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "Solo se pueden editar abonos activos de esta deuda." };
  }

  revalidatePath(`/deudas/${debtId}`);
  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId, paymentId };
}

/**
 * Anula un abono (nunca borrado físico — regla 17 de CLAUDE.md). El trigger
 * revierte el efecto sobre `saldo_pendiente` automáticamente.
 */
export async function undoDebtPayment(paymentId: string, debtId: string): Promise<DebtActionResult> {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  // La deuda debe ser del titular activo (RLS solo garantiza el login).
  const { data: debt } = await supabase
    .from("debt")
    .select("id")
    .eq("id", debtId)
    .eq("titular_id", titular.id)
    .maybeSingle();
  if (!debt) {
    return { success: false, error: "La deuda seleccionada no es válida." };
  }

  const { data, error } = await supabase
    .from("debt_payment")
    .update({ estado: "anulado" })
    .eq("id", paymentId)
    .eq("debt_id", debtId)
    .eq("estado", "activo")
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "El abono seleccionado no es válido." };
  }

  revalidatePath(`/deudas/${debtId}`);
  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId };
}

/**
 * Edita los datos de una deuda ya creada (acreedor, montos, fechas,
 * frecuencia) — pedido del usuario tras ver que no había forma de corregir
 * un valor mal digitado sin borrar y volver a crear. Nunca es un "editar y
 * listo": cada campo que cambia queda en `audit_log` (regla 17 de
 * CLAUDE.md — historial auditable de cambios financieros).
 *
 * `saldo_pendiente` se sobrescribe directo con lo que indique el formulario
 * (igual que `saldo_financiacion` en Moto) — NO se recalcula a partir de
 * `monto_inicial`. Antes se derivaba de `monto_inicial_anterior -
 * saldo_pendiente_actual`, pero eso perpetuaba cualquier desajuste ya
 * existente entre ambos campos en vez de permitir corregirlo (reportado por
 * el usuario: el saldo pendiente no se actualizaba al editar). Al ser un
 * campo editable de forma independiente, no hay un cálculo que proteger de
 * quedar negativo — el propio campo no permite valores negativos (zod).
 */
export async function updateDebt(debtId: string, formData: FormData): Promise<DebtActionResult> {
  const parsed = debtEditSchema.safeParse({
    acreedor: formData.get("acreedor"),
    descripcion: formData.get("descripcion") ?? "",
    montoInicial: formData.get("montoInicial"),
    saldoPendiente: formData.get("saldoPendiente"),
    fechaInicio: formData.get("fechaInicio"),
    fechaVencimiento: formData.get("fechaVencimiento") ?? "",
    cuotaPactada: formData.get("cuotaPactada") ?? "",
    frecuencia: formData.get("frecuencia") ?? "",
    esTarjeta: formData.get("esTarjeta") === "1",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const {
    acreedor,
    descripcion,
    montoInicial,
    saldoPendiente,
    fechaInicio,
    fechaVencimiento,
    cuotaPactada,
    frecuencia,
    esTarjeta,
  } = parsed.data;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  // La deuda debe pertenecer al titular activo — no se confía en que el
  // cliente solo ofrezca deudas válidas (mismo criterio que registerDebtPayment).
  const { data: current, error: currentError } = await supabase
    .from("debt")
    .select("id")
    .eq("id", debtId)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (currentError || !current) {
    return { success: false, error: "La deuda seleccionada no es válida." };
  }

  const { error } = await supabase
    .from("debt")
    .update({
      acreedor,
      descripcion: descripcion || null,
      monto_inicial: montoInicial,
      saldo_pendiente: saldoPendiente,
      fecha_inicio: fechaInicio,
      fecha_vencimiento: fechaVencimiento || null,
      cuota_pactada: cuotaPactada ?? null,
      frecuencia: frecuencia || null,
      es_tarjeta: esTarjeta,
    })
    .eq("id", debtId)
    .eq("titular_id", titular.id);

  if (error) {
    return { success: false, error: dbError(error) };
  }

  // Historial auditable: cada campo que cambió queda en audit_log por el
  // trigger `audit_changes` (0014), en la misma transacción del UPDATE — ya no
  // en una segunda llamada que podía fallar y dejar el cambio sin rastro (H11).

  revalidatePath(`/deudas/${debtId}`);
  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId };
}

/**
 * Marca una deuda como pagada (docs/05-requisitos-funcionales.md — "marcar
 * como pagada sin perder historial"). Es una acción manual, independiente de
 * que `saldo_pendiente` ya haya llegado a 0 — el usuario puede querer
 * cerrarla igual (condonación, redondeo, etc.) sin que la app lo asuma sola.
 */
export async function markDebtPaid(debtId: string): Promise<DebtActionResult> {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data, error } = await supabase
    .from("debt")
    .update({ estado: "pagada" })
    .eq("id", debtId)
    .eq("titular_id", titular.id)
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "La deuda seleccionada no es válida." };
  }

  revalidatePath(`/deudas/${debtId}`);
  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId };
}

/**
 * Anula un registro de deuda creado por error (nunca borrado físico — regla 17). La base lo
 * rechaza si tiene pagos o gastos activos (void_guard, 0019).
 */
export async function annulDebt(debtId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data, error } = await supabase
    .from("debt")
    .update({ estado: "anulada" })
    .eq("id", debtId)
    .eq("titular_id", titular.id)
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "La deuda seleccionada no es válida." };
  }
  revalidatePath("/", "layout");
  return { success: true };
}

/** La tarjeta debe ser del titular activo (RLS solo garantiza el login). */
async function getOwnCard(debtId: string) {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  const { data } = titular
    ? await supabase
        .from("debt")
        .select("id")
        .eq("id", debtId)
        .eq("titular_id", titular.id)
        .maybeSingle()
    : { data: null };
  return { supabase, titular, card: data };
}

function parsePurchase(formData: FormData) {
  return cardPurchaseSchema.safeParse({
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
    descripcion: formData.get("descripcion") ?? "",
    categoryId: formData.get("categoryId") ?? "",
    cuotas: formData.get("cuotas") || "1",
    para: formData.get("para") ?? "",
    persona: formData.get("persona") ?? "",
  });
}

/**
 * Registra una compra con tarjeta. Si es para otra persona, la base crea (o
 * enlaza) su préstamo en la misma transacción (0021). Saldo, gasto y qué parte
 * de los abonos cuenta los resuelve la base, nunca esta action.
 */
export async function registerCardPurchase(
  debtId: string,
  formData: FormData
): Promise<DebtActionResult> {
  const parsed = parsePurchase(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const v = parsed.data;

  const { supabase, titular, card } = await getOwnCard(debtId);
  if (!titular || !card) {
    return { success: false, error: "La tarjeta seleccionada no es válida." };
  }

  const { data, error } = await supabase.rpc("register_debt_purchase", {
    p_debt_id: debtId,
    p_monto: v.monto,
    p_fecha: v.fecha,
    p_descripcion: v.descripcion || null,
    p_category_id: v.categoryId || null,
    p_cuotas: v.cuotas,
    p_loan_id: v.para.startsWith("l:") ? v.para.slice(2) : null,
    p_deudor_titular_id: v.para.startsWith("t:") ? v.para.slice(2) : null,
    p_persona: v.para === "otra" ? v.persona : null,
  });
  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidatePath("/", "layout");
  return { success: true, debtId, purchaseId: data as string };
}

/** Edita una compra activa; si creó un préstamo, la base lo ajusta igual (0021). */
export async function updateCardPurchase(
  purchaseId: string,
  debtId: string,
  formData: FormData
): Promise<DebtActionResult> {
  const parsed = parsePurchase(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const v = parsed.data;
  return changePurchase(purchaseId, debtId, {
    monto: v.monto,
    fecha: v.fecha,
    descripcion: v.descripcion || null,
    category_id: v.categoryId || null,
    cuotas: v.cuotas,
  });
}

/** Anula una compra (nunca borrado físico — regla 17). */
export async function undoCardPurchase(
  purchaseId: string,
  debtId: string
): Promise<DebtActionResult> {
  return changePurchase(purchaseId, debtId, { estado: "anulado" });
}

async function changePurchase(
  purchaseId: string,
  debtId: string,
  values: Record<string, string | number | null>
): Promise<DebtActionResult> {
  const { supabase, titular, card } = await getOwnCard(debtId);
  if (!titular || !card) {
    return { success: false, error: "La tarjeta seleccionada no es válida." };
  }
  const { data, error } = await supabase
    .from("debt_purchase")
    .update(values)
    .eq("id", purchaseId)
    .eq("debt_id", debtId)
    .eq("estado", "activo")
    .select("id");
  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "La compra seleccionada no es válida." };
  }
  revalidatePath("/", "layout");
  return { success: true, debtId };
}
