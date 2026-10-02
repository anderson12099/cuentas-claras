"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import {
  motorcycleSchema,
  motorcyclePaymentSchema,
  motorcycleExpenseSchema,
} from "@/lib/validations/motorcycle";

export interface MotorcycleActionResult {
  success: boolean;
  error?: string;
  motorcycleId?: string;
  paymentId?: string;
  expenseId?: string;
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
 * Edita los datos del crédito de la moto (nombre, saldo, cuota pactada,
 * número de cuotas, tasa, fecha) — mismo pedido que "editar deuda"
 * (`updateDebt` en `deudas/actions.ts`), aplicado también a Moto. Cada campo
 * que cambia queda en `audit_log` (regla 17 de CLAUDE.md). `saldo_financiacion`
 * y `valor_inicial` se sobrescriben directo (no son uno derivado del otro —
 * a diferencia de `debt.saldo_pendiente`, aquí el saldo ya es el estado
 * "actual" que normalmente mantienen los pagos, así que esto es una
 * corrección manual del mismo campo, no un recálculo). `cuotas_restantes` sí
 * se recalcula si cambia `numero_total_cuotas`, para no perder cuántas
 * cuotas ya se pagaron: cuotas_restantes = nuevo_total - cuotas_ya_pagadas.
 */
export async function updateMotorcycle(
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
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
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data: current, error: currentError } = await supabase
    .from("motorcycle")
    .select(
      "nombre, valor_inicial, saldo_financiacion, cuota_pactada, numero_total_cuotas, cuotas_restantes, tasa_interes_mensual, fecha_inicio"
    )
    .eq("id", motorcycleId)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (currentError || !current) {
    return { success: false, error: "La moto seleccionada no es válida." };
  }

  const cuotasPagadas = current.numero_total_cuotas - current.cuotas_restantes;
  const nuevasCuotasRestantes = numeroTotalCuotas - cuotasPagadas;

  if (nuevasCuotasRestantes < 0) {
    return {
      success: false,
      error: `El número total de cuotas no puede ser menor que las ya pagadas (${cuotasPagadas}).`,
    };
  }

  const { error } = await supabase
    .from("motorcycle")
    .update({
      nombre,
      valor_inicial: valorInicial ?? null,
      saldo_financiacion: saldoFinanciacion,
      cuota_pactada: cuotaPactada,
      numero_total_cuotas: numeroTotalCuotas,
      cuotas_restantes: nuevasCuotasRestantes,
      tasa_interes_mensual: tasaInteresMensual,
      fecha_inicio: fechaInicio,
    })
    .eq("id", motorcycleId)
    .eq("titular_id", titular.id);

  if (error) {
    return { success: false, error: error.message };
  }

  const cambios: { campo: string; valor_anterior: string | null; valor_nuevo: string | null }[] = [];
  if (current.nombre !== nombre) {
    cambios.push({ campo: "nombre", valor_anterior: current.nombre, valor_nuevo: nombre });
  }
  if (Number(current.valor_inicial ?? 0) !== (valorInicial ?? 0)) {
    cambios.push({
      campo: "valor_inicial",
      valor_anterior: current.valor_inicial != null ? String(current.valor_inicial) : null,
      valor_nuevo: valorInicial != null ? String(valorInicial) : null,
    });
  }
  if (Number(current.saldo_financiacion) !== saldoFinanciacion) {
    cambios.push({
      campo: "saldo_financiacion",
      valor_anterior: String(current.saldo_financiacion),
      valor_nuevo: String(saldoFinanciacion),
    });
  }
  if (Number(current.cuota_pactada) !== cuotaPactada) {
    cambios.push({
      campo: "cuota_pactada",
      valor_anterior: String(current.cuota_pactada),
      valor_nuevo: String(cuotaPactada),
    });
  }
  if (current.numero_total_cuotas !== numeroTotalCuotas) {
    cambios.push({
      campo: "numero_total_cuotas",
      valor_anterior: String(current.numero_total_cuotas),
      valor_nuevo: String(numeroTotalCuotas),
    });
  }
  if (Number(current.tasa_interes_mensual) !== tasaInteresMensual) {
    cambios.push({
      campo: "tasa_interes_mensual",
      valor_anterior: String(current.tasa_interes_mensual),
      valor_nuevo: String(tasaInteresMensual),
    });
  }
  if (current.fecha_inicio !== fechaInicio) {
    cambios.push({
      campo: "fecha_inicio",
      valor_anterior: current.fecha_inicio,
      valor_nuevo: fechaInicio,
    });
  }

  if (cambios.length > 0) {
    await supabase.from("audit_log").insert(
      cambios.map((c) => ({
        entidad_tipo: "motorcycle",
        entidad_id: motorcycleId,
        titular_id: titular.id,
        campo: c.campo,
        valor_anterior: c.valor_anterior,
        valor_nuevo: c.valor_nuevo,
        changed_by: user?.id ?? null,
      }))
    );
  }

  revalidatePath(`/moto/${motorcycleId}`);
  revalidatePath("/moto");
  revalidatePath("/", "layout");
  return { success: true, motorcycleId };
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

/**
 * Registra un gasto de mantenimiento de la moto (0010_motorcycle_expense.sql)
 * — SOAT, tecnomecánica, pastillas, correa, etc. Independiente del crédito:
 * no toca `saldo_financiacion` ni `cuotas_restantes`, y no pasa por RPC
 * porque no hay ningún cálculo acumulado que proteger (a diferencia de
 * registerMotorcyclePayment arriba) — es solo un registro categorizado.
 */
export async function registerMotorcycleExpense(
  motorcycleId: string,
  formData: FormData
): Promise<MotorcycleActionResult> {
  const parsed = motorcycleExpenseSchema.safeParse({
    categoria: formData.get("categoria"),
    monto: formData.get("monto"),
    fecha: formData.get("fecha"),
    descripcion: formData.get("descripcion") ?? "",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const supabase = await createClient();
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
    return { success: false, error: error.message };
  }

  revalidatePath(`/moto/${motorcycleId}`);
  revalidatePath("/", "layout");
  return { success: true, motorcycleId, expenseId: inserted.id };
}

/**
 * Anula un gasto de mantenimiento (nunca borrado físico — regla 17 de
 * CLAUDE.md). Al no haber saldo acumulado que revertir, es un simple update
 * de estado — no necesita trigger ni RPC.
 */
export async function undoMotorcycleExpense(
  expenseId: string,
  motorcycleId: string
): Promise<MotorcycleActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("motorcycle_expense")
    .update({ estado: "anulado" })
    .eq("id", expenseId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/moto/${motorcycleId}`);
  revalidatePath("/", "layout");
  return { success: true, motorcycleId };
}
