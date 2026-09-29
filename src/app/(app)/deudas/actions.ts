"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { debtSchema, debtPaymentSchema } from "@/lib/validations/debt";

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
