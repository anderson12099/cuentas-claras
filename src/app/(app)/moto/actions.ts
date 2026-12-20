"use server";

import { dbError } from "@/lib/db-error";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import {
  motorcycleSchema,
  motorcyclePaymentSchema,
  motorcycleExpenseSchema,
  motorcycleExpenseCategoryValues,
} from "@/lib/validations/motorcycle";
import { z } from "zod";

const motorcycleExpenseCategorySchema = z.enum(motorcycleExpenseCategoryValues);

export interface MotorcycleActionResult {
  success: boolean;
  error?: string;
  motorcycleId?: string;
  paymentId?: string;
  expenseId?: string;
}

function parseMotorcycleForm(formData: FormData) {
  return motorcycleSchema.safeParse({
    nombre: formData.get("nombre"),
    valorInicial: formData.get("valorInicial") ?? "",
    saldoFinanciacion: formData.get("saldoFinanciacion") ?? "",
    cuotaPactada: formData.get("cuotaPactada") ?? "",
    numeroTotalCuotas: formData.get("numeroTotalCuotas") ?? "",
    tasaInteresMensual: formData.get("tasaInteresMensual") ?? "",
    fechaInicio: formData.get("fechaInicio"),
  });
}

function revalidateMoto(motorcycleId?: string) {
  if (motorcycleId) revalidatePath(`/moto/${motorcycleId}`);
  revalidatePath("/moto");
  revalidatePath("/", "layout");
}

/** La moto debe pertenecer al titular activo (además de RLS). */
async function getOwnedMotorcycle(motorcycleId: string) {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) return { supabase, error: "No hay un titular activo." };
  const { data: moto } = await supabase
    .from("motorcycle")
    .select("id, numero_total_cuotas, cuotas_restantes, saldo_financiacion")
    .eq("id", motorcycleId)
    .eq("titular_id", titular.id)
    .maybeSingle();
  if (!moto) return { supabase, error: "La moto seleccionada no es válida." };
  return { supabase, titular, moto };
}

/** El pago debe ser de esa moto: el id llega del cliente y RLS solo aísla por login. */
async function paymentBelongsTo(
  supabase: Awaited<ReturnType<typeof createClient>>,
  paymentId: string,
  motorcycleId: string
) {
  const { data } = await supabase
    .from("motorcycle_payment")
    .select("id")
    .eq("id", paymentId)
    .eq("motorcycle_id", motorcycleId)
    .maybeSingle();
  return data != null;
}

/**
 * Crea una moto para el titular activo: con crédito (los 4 datos del crédito)
 * o "solo gastos" (ninguno) — R4. `saldo_financiacion` arranca en el saldo
 * actual que indique el usuario; desde ahí, saldo y `cuotas_restantes` solo
 * los tocan las funciones de pago de la base (0012), nunca este action.
 */
export async function createMotorcycle(formData: FormData): Promise<MotorcycleActionResult> {
  const parsed = parseMotorcycleForm(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const v = parsed.data;
  if (v.saldoFinanciacion === 0) {
    return { success: false, error: "El saldo del crédito debe ser mayor que cero." };
  }

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data: inserted, error } = await supabase
    .from("motorcycle")
    .insert({
      titular_id: titular.id,
      nombre: v.nombre,
      valor_inicial: v.valorInicial ?? null,
      saldo_financiacion: v.saldoFinanciacion ?? null,
      cuota_pactada: v.cuotaPactada ?? null,
      numero_total_cuotas: v.numeroTotalCuotas ?? null,
      cuotas_restantes: v.numeroTotalCuotas ?? null,
      tasa_interes_mensual: v.tasaInteresMensual ?? null,
      fecha_inicio: v.fechaInicio,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto();
  return { success: true, motorcycleId: inserted.id };
}

/**
 * Edita los datos de la moto. En una moto con crédito, `saldo_financiacion`
 * es una corrección manual del estado actual; `cuotas_restantes` se ajusta si
 * cambia `numero_total_cuotas` (conserva las ya pagadas). Agregar o quitar el
 * crédito no se construye todavía (R4.4). Cada campo cambiado queda en
 * audit_log por trigger (0014), en la misma transacción del UPDATE (H11).
 */
export async function updateMotorcycle(
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const parsed = parseMotorcycleForm(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const v = parsed.data;

  const { supabase, titular, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto || !titular) return { success: false, error: lookupError };

  const teniaCredito = moto.saldo_financiacion != null;
  const traeCredito = v.saldoFinanciacion !== undefined;
  if (teniaCredito !== traeCredito) {
    return {
      success: false,
      error: teniaCredito
        ? "Esta moto tiene crédito: completa todos sus datos."
        : "Esta moto es solo de gastos: no se le puede agregar un crédito todavía.",
    };
  }

  let cuotasRestantes: number | null = null;
  if (teniaCredito) {
    const cuotasPagadas = (moto.numero_total_cuotas ?? 0) - (moto.cuotas_restantes ?? 0);
    cuotasRestantes = (v.numeroTotalCuotas ?? 0) - cuotasPagadas;
    if (cuotasRestantes < 0) {
      return {
        success: false,
        error: `El número total de cuotas no puede ser menor que las ya pagadas (${cuotasPagadas}).`,
      };
    }
  }

  const { error } = await supabase
    .from("motorcycle")
    .update({
      nombre: v.nombre,
      valor_inicial: v.valorInicial ?? null,
      saldo_financiacion: v.saldoFinanciacion ?? null,
      cuota_pactada: v.cuotaPactada ?? null,
      numero_total_cuotas: v.numeroTotalCuotas ?? null,
      cuotas_restantes: cuotasRestantes,
      tasa_interes_mensual: v.tasaInteresMensual ?? null,
      fecha_inicio: v.fechaInicio,
    })
    .eq("id", motorcycleId)
    .eq("titular_id", titular.id);

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId };
}

function parsePayment(formData: FormData) {
  return motorcyclePaymentSchema.safeParse({
    tipo: formData.get("tipo"),
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
  });
}

/**
 * Registra una cuota, un abono parcial (quincenal) o un abono a capital. Todo
 * el cálculo (interés, capital, saldo, plazo) ocurre en
 * `register_motorcycle_payment` (0012), y su movimiento de gasto
 * ("Pago de deudas") se crea en la misma transacción (0014).
 */
export async function registerMotorcyclePayment(
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const parsed = parsePayment(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };

  const { data: payment, error } = await supabase.rpc("register_motorcycle_payment", {
    p_motorcycle_id: motorcycleId,
    p_tipo: parsed.data.tipo,
    p_monto: parsed.data.monto,
    p_fecha: parsed.data.fecha,
  });

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId, paymentId: payment?.id };
}

export interface MotorcyclePaymentPreview {
  interes: number | null;
  capital: number;
  saldoDespues: number;
  cuotasRestantesAntes: number;
  cuotasRestantesDespues: number;
  cuotaPactada: number;
}

/**
 * Vista previa del efecto de un pago, con la MISMA fórmula de la base y sin
 * escribir nada (R5.1): "Saldo quedará en $X. Cuotas restantes: N → M".
 */
export async function previewMotorcyclePayment(
  motorcycleId: string,
  formData: FormData
): Promise<{ success: boolean; error?: string; preview?: MotorcyclePaymentPreview }> {
  const parsed = parsePayment(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };

  const { data, error } = await supabase
    .rpc("preview_motorcycle_payment", {
      p_motorcycle_id: motorcycleId,
      p_tipo: parsed.data.tipo,
      p_monto: parsed.data.monto,
      p_fecha: parsed.data.fecha,
    })
    .single<{
      interes: number | null;
      capital: number;
      saldo_despues: number;
      cuotas_restantes_antes: number;
      cuotas_restantes_despues: number;
      cuota_pactada: number;
    }>();

  if (error || !data) {
    return { success: false, error: error ? dbError(error) : "No se pudo calcular el pago." };
  }
  return {
    success: true,
    preview: {
      interes: data.interes != null ? Number(data.interes) : null,
      capital: Number(data.capital),
      saldoDespues: Number(data.saldo_despues),
      cuotasRestantesAntes: data.cuotas_restantes_antes,
      cuotasRestantesDespues: data.cuotas_restantes_despues,
      cuotaPactada: Number(data.cuota_pactada),
    },
  };
}

/**
 * Edita el ÚLTIMO pago activo (R6.4): la base lo recalcula desde el estado
 * previo a ese pago, actualiza saldo, plazo y movimiento, y deja el cambio en
 * audit_log, todo en una transacción (`edit_motorcycle_payment`, 0012/0014).
 * Un pago anterior se rechaza con "Solo se puede editar el último pago…".
 */
export async function editMotorcyclePayment(
  paymentId: string,
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const parsed = parsePayment(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };
  if (!(await paymentBelongsTo(supabase, paymentId, motorcycleId))) {
    return { success: false, error: "El pago seleccionado no es de esta moto." };
  }

  const { error } = await supabase.rpc("edit_motorcycle_payment", {
    p_payment_id: paymentId,
    p_tipo: parsed.data.tipo,
    p_monto: parsed.data.monto,
    p_fecha: parsed.data.fecha,
  });

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId, paymentId };
}

/**
 * Reclasifica el último pago como Gasto de moto (R6.6): anula el pago
 * (restaura saldo y plazo), crea el gasto y los enlaza en audit_log, en una
 * sola transacción (`reclassify_motorcycle_payment`, 0014).
 */
export async function reclassifyMotorcyclePayment(
  paymentId: string,
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const categoria = motorcycleExpenseCategorySchema.safeParse(formData.get("categoria"));
  if (!categoria.success) {
    return { success: false, error: "Elige la categoría del gasto." };
  }
  const descripcion = String(formData.get("descripcion") ?? "").trim().slice(0, 280);

  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };
  if (!(await paymentBelongsTo(supabase, paymentId, motorcycleId))) {
    return { success: false, error: "El pago seleccionado no es de esta moto." };
  }

  const { data: expenseId, error } = await supabase.rpc("reclassify_motorcycle_payment", {
    p_payment_id: paymentId,
    p_categoria: categoria.data,
    p_descripcion: descripcion || null,
  });

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId, paymentId, expenseId: expenseId ?? undefined };
}

/**
 * Deshace el último pago (nunca borrado físico — regla 17). Restaura el
 * saldo y las cuotas que había antes de ese pago (R5.3) y anula su movimiento.
 */
export async function undoMotorcyclePayment(
  paymentId: string,
  motorcycleId: string
): Promise<MotorcycleActionResult> {
  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };
  if (!(await paymentBelongsTo(supabase, paymentId, motorcycleId))) {
    return { success: false, error: "El pago seleccionado no es de esta moto." };
  }

  const { error } = await supabase.rpc("undo_motorcycle_payment", {
    p_payment_id: paymentId,
  });

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId };
}

function parseExpense(formData: FormData) {
  return motorcycleExpenseSchema.safeParse({
    categoria: formData.get("categoria"),
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
    descripcion: formData.get("descripcion") ?? "",
  });
}

/**
 * Registra un Gasto de la moto (SOAT, mantenimiento…; R2.3). No toca el
 * crédito; su movimiento de gasto ("Moto") se crea en la misma transacción
 * por trigger (0014), en el titular dueño de la moto.
 */
export async function registerMotorcycleExpense(
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const parsed = parseExpense(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };

  const { data: inserted, error } = await supabase
    .from("motorcycle_expense")
    .insert({
      motorcycle_id: motorcycleId,
      categoria: parsed.data.categoria,
      monto: parsed.data.monto,
      fecha: parsed.data.fecha,
      descripcion: parsed.data.descripcion || null,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId, expenseId: inserted.id };
}

/**
 * Edita un gasto de moto activo (R6.5). Su movimiento y el audit_log se
 * actualizan en la misma transacción por trigger (0014).
 */
export async function updateMotorcycleExpense(
  expenseId: string,
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const parsed = parseExpense(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };

  const { data, error } = await supabase
    .from("motorcycle_expense")
    .update({
      categoria: parsed.data.categoria,
      monto: parsed.data.monto,
      fecha: parsed.data.fecha,
      descripcion: parsed.data.descripcion || null,
    })
    .eq("id", expenseId)
    .eq("motorcycle_id", motorcycleId)
    .eq("estado", "activo")
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "Solo se pueden editar gastos activos de esta moto." };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId, expenseId };
}

/**
 * Anula un gasto de moto (nunca borrado físico — regla 17). Su movimiento
 * queda anulado en la misma operación (trigger, 0014).
 */
export async function undoMotorcycleExpense(
  expenseId: string,
  motorcycleId: string
): Promise<MotorcycleActionResult> {
  const { supabase, moto, error: lookupError } = await getOwnedMotorcycle(motorcycleId);
  if (!moto) return { success: false, error: lookupError };

  const { error } = await supabase
    .from("motorcycle_expense")
    .update({ estado: "anulado" })
    .eq("id", expenseId)
    .eq("motorcycle_id", motorcycleId)
    .eq("estado", "activo");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidateMoto(motorcycleId);
  return { success: true, motorcycleId };
}

/**
 * Anula un registro de moto creado por error (nunca borrado físico — regla 17). La base lo
 * rechaza si tiene pagos o gastos activos (void_guard, 0019).
 */
export async function annulMotorcycle(motorcycleId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data, error } = await supabase
    .from("motorcycle")
    .update({ estado: "anulada" })
    .eq("id", motorcycleId)
    .eq("titular_id", titular.id)
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "La moto seleccionada no es válida." };
  }
  revalidatePath("/", "layout");
  return { success: true };
}
