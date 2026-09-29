"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { motorcycleSchema, motorcyclePaymentSchema } from "@/lib/validations/motorcycle";

export interface MotorcycleActionResult {
  success: boolean;
  error?: string;
  motorcycleId?: string;
  paymentId?: string;
}

/**
 * Crea el crédito de la moto para el titular activo. `saldo_financiacion`
 * arranca en el saldo actual que el usuario indique (no necesariamente igual
 * a `valor_inicial` — el crédito ya puede llevar cuotas pagadas fuera de la
 * app, como el real de "Deuda Moto" en el Excel). A partir de aquí, tanto
 * `saldo_financiacion` como `cuotas_restantes` solo los toca
 * `register_motorcycle_payment`/`undo_motorcycle_payment`
 * (0006_motorcycle_functions.sql), nunca este action ni el cliente.
 */
export async function createMotorcycle(formData: FormData): Promise<MotorcycleActionResult> {
  const parsed = motorcycleSchema.safeParse({
    nombre: formData.get("nombre"),
    valorInicial: formData.get("valorInicial") ?? "",
    saldoFinanciacion: formData.get("saldoFinanciacion"),
    cuotaPactada: formData.get("cuotaPactada"),
    numeroTotalCuotas: formData.get("numeroTotalCuotas"),
    tasaInteresMensual: formData.get("tasaInteresMensual"),
    fechaInicio: formData.get("fechaInicio"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const {
    nombre,
    valorInicial,
    saldoFinanciacion,
    cuotaPactada,
    numeroTotalCuotas,
    tasaInteresMensual,
    fechaInicio,
  } = parsed.data;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data: inserted, error } = await supabase
    .from("motorcycle")
    .insert({
      titular_id: titular.id,
      nombre,
      valor_inicial: valorInicial ?? null,
      saldo_financiacion: saldoFinanciacion,
      cuota_pactada: cuotaPactada,
      numero_total_cuotas: numeroTotalCuotas,
      cuotas_restantes: numeroTotalCuotas,
      tasa_interes_mensual: tasaInteresMensual,
      fecha_inicio: fechaInicio,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/moto");
  revalidatePath("/", "layout");
  return { success: true, motorcycleId: inserted.id };
}

/**
 * Registra una cuota o un abono a capital. Todo el cálculo (interés,
 * capital, nuevo saldo, cuotas restantes bajo "reducción de plazo") ocurre
 * dentro de `register_motorcycle_payment` en la base de datos — nunca aquí
 * ni en el cliente (regla de CLAUDE.md: "el saldo se calcula siempre en
 * backend, nunca en el frontend ni a mano").
 */
export async function registerMotorcyclePayment(
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const parsed = motorcyclePaymentSchema.safeParse({
    tipo: formData.get("tipo"),
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const supabase = await createClient();
  const { data: payment, error } = await supabase.rpc("register_motorcycle_payment", {
    p_motorcycle_id: motorcycleId,
    p_tipo: parsed.data.tipo,
    p_monto: parsed.data.monto,
    p_fecha: parsed.data.fecha,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/moto/${motorcycleId}`);
  revalidatePath("/moto");
  revalidatePath("/", "layout");
  return { success: true, motorcycleId, paymentId: payment?.id };
}

/**
 * Deshace el último pago registrado (nunca borrado físico — regla 17 de
 * CLAUDE.md). `undo_motorcycle_payment` rechaza deshacer un movimiento que
 * no sea el más reciente del crédito.
 */
export async function undoMotorcyclePayment(
  paymentId: string,
  motorcycleId: string
): Promise<MotorcycleActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_motorcycle_payment", {
    p_payment_id: paymentId,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/moto/${motorcycleId}`);
  revalidatePath("/moto");
  revalidatePath("/", "layout");
  return { success: true, motorcycleId };
}
