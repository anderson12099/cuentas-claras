import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface Titular {
  id: string;
  nombre: string;
}

/** Mantiene el nombre anterior (`ActiveTitular`) como alias — no rompe imports existentes. */
export type ActiveTitular = Titular;

/**
 * Cookie que persiste cuál titular está activo en esta sesión de navegador.
 * httpOnly: el valor no se decide desde el cliente sin pasar por
 * `setActiveTitular`, que valida contra la base de datos antes de guardarlo.
 */
export const ACTIVE_TITULAR_COOKIE = "titular_activo_id";

/**
 * Todos los titulares activos del login (docs/04-casos-de-uso.md — Caso 0:
 * Gestionar titulares). Hoy son, como máximo, Anderson y Alejandra — los dos
 * titulares reales confirmados en el Excel (docs/01-analisis-excel.md §1) —
 * pero el modelo no asume ese límite (docs/00-plan-trabajo.md §3.8).
 */
export async function getTitulares(supabase: SupabaseServerClient): Promise<Titular[]> {
  const { data, error } = await supabase
    .from("titular")
    .select("id, nombre")
    .eq("estado", "activo")
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`No se pudieron obtener los titulares: ${error.message}`);
  }

  return data ?? [];
}

/**
 * Titular activo para esta sesión de navegador: el que esté guardado en la
 * cookie `titular_activo_id`, si todavía pertenece al login y sigue activo;
 * si no hay cookie o ya no es válida, cae al primero por antigüedad (mismo
 * comportamiento que antes de existir el selector). Nunca se confía en el
 * valor de la cookie sin cruzarlo contra la lista real — evita que alguien
 * fuerce el id de un titular ajeno.
 */
export async function getActiveTitular(
  supabase: SupabaseServerClient
): Promise<Titular | null> {
  const titulares = await getTitulares(supabase);
  if (titulares.length === 0) {
    return null;
  }

  const cookieStore = await cookies();
  const activeId = cookieStore.get(ACTIVE_TITULAR_COOKIE)?.value;
  const match = activeId ? titulares.find((t) => t.id === activeId) : undefined;

  return match ?? titulares[0];
}
