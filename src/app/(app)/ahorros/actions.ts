"use server";

import { dbError } from "@/lib/db-error";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { savingsGoalSchema, savingsContributionSchema } from "@/lib/validations/savings";

export interface SavingsActionResult {
  success: boolean;
  error?: string;
  goalId?: string;
  contributionId?: string;
}

/**
 * Crea la meta de ahorro del titular activo. El MVP soporta una sola meta
 * simple (docs/04-casos-de-uso.md, caso 14) — la UI (`/ahorros`) ya evita
 * mostrar el formulario si ya existe una, pero el server action no depende
 * de eso: si el usuario fuerza una segunda, simplemente se crea otra activa.
 */
export async function createSavingsGoal(formData: FormData): Promise<SavingsActionResult> {
  const parsed = savingsGoalSchema.safeParse({
    nombre: formData.get("nombre"),
    montoObjetivo: formData.get("montoObjetivo"),
    fechaObjetivo: formData.get("fechaObjetivo") ?? "",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { nombre, montoObjetivo, fechaObjetivo } = parsed.data;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data: inserted, error } = await supabase
    .from("savings_goal")
    .insert({
      titular_id: titular.id,
      nombre,
      monto_objetivo: montoObjetivo,
      fecha_objetivo: fechaObjetivo || null,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }

  revalidatePath("/ahorros");
  revalidatePath("/", "layout");
  return { success: true, goalId: inserted.id };
}

/**
 * Registra un aporte o retiro. `savings_goal.total_ahorrado` nunca se toca
 * aquí — lo hace el trigger de base de datos al insertar en
 * `savings_contribution` (0008_savings_trigger.sql), de forma atómica. Un
 * retiro que dejaría el total en negativo lo rechaza el trigger, no esta
 * validación de formulario.
 */
export async function registerContribution(
  goalId: string,
  formData: FormData
): Promise<SavingsActionResult> {
  const parsed = savingsContributionSchema.safeParse({
    tipo: formData.get("tipo"),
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

  // La meta debe pertenecer al titular activo — mismo criterio que
  // registerDebtPayment: no se confía en que el cliente solo ofrezca metas
  // válidas.
  const { data: goal, error: goalError } = await supabase
    .from("savings_goal")
    .select("id")
    .eq("id", goalId)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (goalError || !goal) {
    return { success: false, error: "La meta seleccionada no es válida." };
  }

  const { data: inserted, error } = await supabase
    .from("savings_contribution")
    .insert({
      savings_goal_id: goalId,
      tipo: parsed.data.tipo,
      monto: parsed.data.monto,
      fecha: parsed.data.fecha,
    })
    .select("id")
    .single();

  if (error) {
    // El mensaje de "no puede quedar en negativo" llega aquí tal cual desde
    // la excepción del trigger (Postgres lo propaga como error de la
    // consulta), así que se muestra directo en vez de un genérico.
    return { success: false, error: dbError(error) };
  }

  revalidatePath("/ahorros");
  revalidatePath("/", "layout");
  return { success: true, goalId, contributionId: inserted.id };
}

/**
 * Edita un aporte/retiro activo (R6.3): tipo, monto y fecha. La base
 * recalcula `total_ahorrado` por diferencia (rechaza si queda negativo),
 * reevalúa activa/cumplida, crea/actualiza/anula el movimiento "Ahorro"
 * (solo los aportes lo tienen, R2.10) y deja el cambio en audit_log — todo en
 * la misma transacción del UPDATE (0014).
 */
export async function updateContribution(
  contributionId: string,
  goalId: string,
  formData: FormData
): Promise<SavingsActionResult> {
  const parsed = savingsContributionSchema.safeParse({
    tipo: formData.get("tipo"),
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

  const { data: goal } = await supabase
    .from("savings_goal")
    .select("id")
    .eq("id", goalId)
    .eq("titular_id", titular.id)
    .maybeSingle();
  if (!goal) {
    return { success: false, error: "La meta seleccionada no es válida." };
  }

  const { data, error } = await supabase
    .from("savings_contribution")
    .update({ tipo: parsed.data.tipo, monto: parsed.data.monto, fecha: parsed.data.fecha })
    .eq("id", contributionId)
    .eq("savings_goal_id", goalId)
    .eq("estado", "activo")
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "Solo se pueden editar aportes o retiros activos de esta meta." };
  }

  revalidatePath("/ahorros");
  revalidatePath("/", "layout");
  return { success: true, goalId, contributionId };
}

/**
 * Anula un aporte/retiro (nunca borrado físico — regla 17 de CLAUDE.md). El
 * trigger revierte el efecto sobre `total_ahorrado` automáticamente.
 */
export async function undoContribution(
  contributionId: string,
  goalId: string
): Promise<SavingsActionResult> {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  // La meta debe ser del titular activo (RLS solo garantiza el login).
  const { data: goal } = await supabase
    .from("savings_goal")
    .select("id")
    .eq("id", goalId)
    .eq("titular_id", titular.id)
    .maybeSingle();
  if (!goal) {
    return { success: false, error: "La meta seleccionada no es válida." };
  }

  const { data, error } = await supabase
    .from("savings_contribution")
    .update({ estado: "anulado" })
    .eq("id", contributionId)
    .eq("savings_goal_id", goalId)
    .eq("estado", "activo")
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "El aporte seleccionado no es válido." };
  }

  revalidatePath("/ahorros");
  revalidatePath("/", "layout");
  return { success: true, goalId };
}

/** Cambia columnas de una meta del titular activo. Todo cambio queda en audit_log (0020). */
async function patchGoal(
  goalId: string,
  values: Record<string, string | number | null>
): Promise<SavingsActionResult> {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  const { data, error } = await supabase
    .from("savings_goal")
    .update(values)
    .eq("id", goalId)
    .eq("titular_id", titular.id)
    .select("id");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "La meta seleccionada no es válida." };
  }

  revalidatePath("/", "layout");
  return { success: true, goalId };
}

/** Edita nombre, objetivo y fecha. "Cumplida" se recalcula en la base (0020). */
export async function updateSavingsGoal(
  goalId: string,
  formData: FormData
): Promise<SavingsActionResult> {
  const parsed = savingsGoalSchema.safeParse({
    nombre: formData.get("nombre"),
    montoObjetivo: formData.get("montoObjetivo"),
    fechaObjetivo: formData.get("fechaObjetivo") ?? "",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  return patchGoal(goalId, {
    nombre: parsed.data.nombre,
    monto_objetivo: parsed.data.montoObjetivo,
    fecha_objetivo: parsed.data.fechaObjetivo || null,
  });
}

/** Inactiva una meta: deja de pedir aportes sin perder lo ahorrado ni su historial. */
export async function archiveSavingsGoal(goalId: string): Promise<SavingsActionResult> {
  return patchGoal(goalId, { estado: "archivada" });
}

/** La base decide si vuelve como "activa" o "cumplida" según lo ahorrado (0020). */
export async function reactivateSavingsGoal(goalId: string): Promise<SavingsActionResult> {
  return patchGoal(goalId, { estado: "activa" });
}

/** Anula una meta creada por error; la base lo rechaza si tiene aportes activos (0020). */
export async function annulSavingsGoal(goalId: string): Promise<SavingsActionResult> {
  return patchGoal(goalId, { estado: "anulada" });
}
