"use server";

import { dbError } from "@/lib/db-error";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular, getTitulares } from "@/lib/titular";
import { getLoanForTitular } from "@/lib/loans";
import { loanSchema, loanPaymentSchema } from "@/lib/validations/loan";

export interface LoanActionResult {
  success: boolean;
  error?: string;
  loanId?: string;
  paymentId?: string;
}

function revalidateLoans(loanId?: string) {
  if (loanId) revalidatePath(`/prestamos/${loanId}`);
  revalidatePath("/prestamos");
  revalidatePath("/", "layout");
}

function parseLoanForm(formData: FormData) {
  return loanSchema.safeParse({
    deudorTitularId: formData.get("deudorTitularId") ?? "",
    personaEntidad: formData.get("personaEntidad") ?? "",
    concepto: formData.get("concepto") ?? "",
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
    fechaVencimiento: formData.get("fechaVencimiento") ?? "",
    cuotaSugerida: formData.get("cuotaSugerida") ?? "",
    frecuencia: formData.get("frecuencia") ?? "",
    tipoInteres: formData.get("tipoInteres") || undefined,
    valorInteres: formData.get("valorInteres") ?? "",
    notas: formData.get("notas") ?? "",
  });
}

/**
 * Crea un préstamo otorgado por el titular activo (R4b). El desembolso no es
 * gasto de quien presta ni ingreso del deudor (R4b.6): no se crea ningún
 * movimiento. `saldo_pendiente` lo fija la base (= monto, + interés fijo si
 * aplica), nunca esta action.
 */
export async function createLoan(formData: FormData): Promise<LoanActionResult> {
  const parsed = parseLoanForm(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  // Deudor-titular: debe ser otro titular activo de este login (la base lo
  // vuelve a validar en loan_before_write).
  let personaEntidad = v.personaEntidad || "";
  if (v.deudorTitularId) {
    const deudor = (await getTitulares(supabase)).find((t) => t.id === v.deudorTitularId);
    if (!deudor || deudor.id === titular.id) {
      return { success: false, error: "El deudor seleccionado no es válido." };
    }
    personaEntidad = deudor.nombre;
  }

  const { data, error } = await supabase
    .from("loan")
    .insert({
      titular_id: titular.id,
      direccion: "otorgado",
      persona_entidad: personaEntidad,
      deudor_titular_id: v.deudorTitularId || null,
      concepto: v.concepto || null,
      monto: v.monto,
      fecha: v.fecha,
      fecha_vencimiento: v.fechaVencimiento || null,
      cuota_sugerida: v.cuotaSugerida ?? null,
      frecuencia: v.frecuencia || null,
      tipo_interes: v.tipoInteres,
      valor_interes: v.tipoInteres === "ninguno" ? null : (v.valorInteres ?? null),
      notas: v.notas || null,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateLoans(data.id);
  return { success: true, loanId: data.id };
}

/**
 * Edita los datos del préstamo (solo quien prestó). El tipo de interés no se
 * cambia después de crear; el saldo se ajusta en la base por la diferencia de
 * monto; cada campo cambiado queda en audit_log por trigger (0014).
 */
export async function updateLoan(loanId: string, formData: FormData): Promise<LoanActionResult> {
  const parsed = parseLoanForm(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  let personaEntidad = v.personaEntidad || "";
  if (v.deudorTitularId) {
    const deudor = (await getTitulares(supabase)).find((t) => t.id === v.deudorTitularId);
    if (!deudor || deudor.id === titular.id) {
      return { success: false, error: "El deudor seleccionado no es válido." };
    }
    personaEntidad = deudor.nombre;
  }

  const { data, error } = await supabase
    .from("loan")
    .update({
      persona_entidad: personaEntidad,
      deudor_titular_id: v.deudorTitularId || null,
      concepto: v.concepto || null,
      monto: v.monto,
      fecha: v.fecha,
      fecha_vencimiento: v.fechaVencimiento || null,
      cuota_sugerida: v.cuotaSugerida ?? null,
      frecuencia: v.frecuencia || null,
      valor_interes: v.tipoInteres === "ninguno" ? null : (v.valorInteres ?? null),
      notas: v.notas || null,
    })
    .eq("id", loanId)
    .eq("titular_id", titular.id) // solo el prestamista edita el préstamo
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "El préstamo seleccionado no es válido." };
  }
  revalidateLoans(loanId);
  return { success: true, loanId };
}

/**
 * Registra un abono de monto libre (R4b.4), desde el perfil de quien prestó
 * o del deudor. La base baja el saldo (paga primero intereses), rechaza un
 * abono mayor al saldo y, si el deudor es titular, crea su movimiento de gasto
 * en la misma transacción (0013/0014).
 */
export async function registerLoanPayment(
  loanId: string,
  formData: FormData
): Promise<LoanActionResult> {
  const parsed = loanPaymentSchema.safeParse({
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
  if (!(await getLoanForTitular(supabase, loanId, titular.id))) {
    return { success: false, error: "El préstamo seleccionado no es válido." };
  }

  const { data, error } = await supabase
    .from("loan_payment")
    .insert({ loan_id: loanId, tipo: "abono", monto: parsed.data.monto, fecha: parsed.data.fecha })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateLoans(loanId);
  return { success: true, loanId, paymentId: data.id };
}

/** Busca un abono/cargo activo y confirma que su préstamo sea del titular activo. */
async function getActiveLoanPayment(paymentId: string) {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) return { supabase, error: "No hay un titular activo." };

  const { data: payment } = await supabase
    .from("loan_payment")
    .select("id, loan_id, estado")
    .eq("id", paymentId)
    .maybeSingle();
  if (!payment || !(await getLoanForTitular(supabase, payment.loan_id, titular.id))) {
    return { supabase, error: "El registro seleccionado no es válido." };
  }
  if (payment.estado !== "activo") {
    return { supabase, error: "Un registro anulado no se puede modificar." };
  }
  return { supabase, payment };
}

/**
 * Edita un abono o un cargo de interés (R4b.11, R6.2). El saldo se recalcula
 * por diferencia, el movimiento del deudor se actualiza y el cambio queda en
 * audit_log — todo en la misma operación de base de datos (triggers).
 */
export async function updateLoanPayment(
  paymentId: string,
  formData: FormData
): Promise<LoanActionResult> {
  const parsed = loanPaymentSchema.safeParse({
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { supabase, payment, error: lookupError } = await getActiveLoanPayment(paymentId);
  if (!payment) return { success: false, error: lookupError };

  const { error } = await supabase
    .from("loan_payment")
    .update({ monto: parsed.data.monto, fecha: parsed.data.fecha })
    .eq("id", paymentId)
    .eq("estado", "activo");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateLoans(payment.loan_id);
  return { success: true, loanId: payment.loan_id, paymentId };
}

/** Anula un abono o un cargo de interés (nunca borrado físico — regla 17). */
export async function undoLoanPayment(paymentId: string): Promise<LoanActionResult> {
  const { supabase, payment, error: lookupError } = await getActiveLoanPayment(paymentId);
  if (!payment) return { success: false, error: lookupError };

  const { error } = await supabase
    .from("loan_payment")
    .update({ estado: "anulado" })
    .eq("id", paymentId)
    .eq("estado", "activo");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateLoans(payment.loan_id);
  return { success: true, loanId: payment.loan_id, paymentId };
}

/**
 * Anula un préstamo creado por error (nunca borrado físico — regla 17). La base lo
 * rechaza si tiene pagos o gastos activos (void_guard, 0019).
 */
export async function annulLoan(loanId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data, error } = await supabase
    .from("loan")
    .update({ estado: "anulado" })
    .eq("id", loanId)
    .eq("titular_id", titular.id)
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "El préstamo seleccionado no es válido." };
  }
  revalidatePath("/", "layout");
  return { success: true };
}
