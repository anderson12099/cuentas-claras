"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { debtSchema, debtEditSchema, debtPaymentSchema } from "@/lib/validations/debt";

export interface DebtActionResult {
  success: boolean;
  error?: string;
  debtId?: string;
  paymentId?: string;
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
    montoInicial: formData.get("montoInicial"),
    fechaInicio: formData.get("fechaInicio"),
    fechaVencimiento: formData.get("fechaVencimiento") ?? "",
    cuotaPactada: formData.get("cuotaPactada") ?? "",
    frecuencia: formData.get("frecuencia") ?? "",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { acreedor, montoInicial, fechaInicio, fechaVencimiento, cuotaPactada, frecuencia } =
    parsed.data;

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
      monto_inicial: montoInicial,
      saldo_pendiente: montoInicial,
      fecha_inicio: fechaInicio,
      fecha_vencimiento: fechaVencimiento || null,
      cuota_pactada: cuotaPactada ?? null,
      frecuencia: frecuencia || null,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: error.message };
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
    return { success: false, error: error.message };
  }

  revalidatePath(`/deudas/${debtId}`);
  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId, paymentId: inserted.id };
}

/**
 * Anula un abono (nunca borrado físico — regla 17 de CLAUDE.md). El trigger
 * revierte el efecto sobre `saldo_pendiente` automáticamente.
 */
export async function undoDebtPayment(paymentId: string, debtId: string): Promise<DebtActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("debt_payment")
    .update({ estado: "anulado" })
    .eq("id", paymentId);

  if (error) {
    return { success: false, error: error.message };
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
    montoInicial: formData.get("montoInicial"),
    saldoPendiente: formData.get("saldoPendiente"),
    fechaInicio: formData.get("fechaInicio"),
    fechaVencimiento: formData.get("fechaVencimiento") ?? "",
    cuotaPactada: formData.get("cuotaPactada") ?? "",
    frecuencia: formData.get("frecuencia") ?? "",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const {
    acreedor,
    montoInicial,
    saldoPendiente,
    fechaInicio,
    fechaVencimiento,
    cuotaPactada,
    frecuencia,
  } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  // La deuda debe pertenecer al titular activo — no se confía en que el
  // cliente solo ofrezca deudas válidas (mismo criterio que registerDebtPayment).
  const { data: current, error: currentError } = await supabase
    .from("debt")
    .select("acreedor, monto_inicial, saldo_pendiente, fecha_inicio, fecha_vencimiento, cuota_pactada, frecuencia")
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
      monto_inicial: montoInicial,
      saldo_pendiente: saldoPendiente,
      fecha_inicio: fechaInicio,
      fecha_vencimiento: fechaVencimiento || null,
      cuota_pactada: cuotaPactada ?? null,
      frecuencia: frecuencia || null,
    })
    .eq("id", debtId)
    .eq("titular_id", titular.id);

  if (error) {
    return { success: false, error: error.message };
  }

  // Historial auditable: un registro por cada campo que realmente cambió,
  // nunca un "editar y listo" silencioso (regla 17 de CLAUDE.md).
  const cambios: { campo: string; valor_anterior: string | null; valor_nuevo: string | null }[] = [];
  if (current.acreedor !== acreedor) {
    cambios.push({ campo: "acreedor", valor_anterior: current.acreedor, valor_nuevo: acreedor });
  }
  if (Number(current.monto_inicial) !== montoInicial) {
    cambios.push({
      campo: "monto_inicial",
      valor_anterior: String(current.monto_inicial),
      valor_nuevo: String(montoInicial),
    });
  }
  if (Number(current.saldo_pendiente) !== saldoPendiente) {
    cambios.push({
      campo: "saldo_pendiente",
      valor_anterior: String(current.saldo_pendiente),
      valor_nuevo: String(saldoPendiente),
    });
  }
  if (current.fecha_inicio !== fechaInicio) {
    cambios.push({
      campo: "fecha_inicio",
      valor_anterior: current.fecha_inicio,
      valor_nuevo: fechaInicio,
    });
  }
  if ((current.fecha_vencimiento ?? null) !== (fechaVencimiento || null)) {
    cambios.push({
      campo: "fecha_vencimiento",
      valor_anterior: current.fecha_vencimiento,
      valor_nuevo: fechaVencimiento || null,
    });
  }
  if (Number(current.cuota_pactada ?? 0) !== (cuotaPactada ?? 0)) {
    cambios.push({
      campo: "cuota_pactada",
      valor_anterior: current.cuota_pactada != null ? String(current.cuota_pactada) : null,
      valor_nuevo: cuotaPactada != null ? String(cuotaPactada) : null,
    });
  }
  if ((current.frecuencia ?? null) !== (frecuencia || null)) {
    cambios.push({
      campo: "frecuencia",
      valor_anterior: current.frecuencia,
      valor_nuevo: frecuencia || null,
    });
  }

  if (cambios.length > 0) {
    await supabase.from("audit_log").insert(
      cambios.map((c) => ({
        entidad_tipo: "debt",
        entidad_id: debtId,
        titular_id: titular.id,
        campo: c.campo,
        valor_anterior: c.valor_anterior,
        valor_nuevo: c.valor_nuevo,
        changed_by: user?.id ?? null,
      }))
    );
  }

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

  const { error } = await supabase.from("debt").update({ estado: "pagada" }).eq("id", debtId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/deudas/${debtId}`);
  revalidatePath("/deudas");
  revalidatePath("/", "layout");
  return { success: true, debtId };
}
