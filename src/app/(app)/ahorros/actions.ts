"use server";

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
    return { success: false, error: error.message };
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
    return { success: false, error: error.message };
  }

  revalidatePath("/ahorros");
  revalidatePath("/", "layout");
  return { success: true, goalId, contributionId: inserted.id };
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

  const { error } = await supabase
    .from("savings_contribution")
    .update({ estado: "anulado" })
    .eq("id", contributionId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/ahorros");
  revalidatePath("/", "layout");
  return { success: true, goalId };
}

/**
 * Archiva una meta manualmente (0009_savings_goal_auto_cumplida.sql):
 * "cumplida" ahora es automático (lo pone el trigger cuando total_ahorrado
 * >= monto_objetivo) — esta acción es para cuando el usuario quiere cerrar
 * o pausar una meta sin que dependa de llegar al monto (p.ej. ya no la va a
 * seguir, o cambió de objetivo). El trigger nunca revierte 'archivada'.
 */
export async function archiveSavingsGoal(goalId: string): Promise<SavingsActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("savings_goal")
    .update({ estado: "archivada" })
    .eq("id", goalId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/ahorros");
  revalidatePath("/", "layout");
  return { success: true, goalId };
}
