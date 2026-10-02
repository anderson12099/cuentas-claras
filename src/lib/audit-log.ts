import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface EditLogRow {
  id: string;
  campo: string;
  valor_anterior: string | null;
  valor_nuevo: string | null;
  changed_at: string;
}

/**
 * Historial de ediciones de una entidad (deuda, moto, etc.) — lee `audit_log`
 * (0001_initial_schema.sql §5), que `updateDebt`/`updateMotorcycle`
 * (`deudas/actions.ts`, `moto/actions.ts`) llenan con un registro por cada
 * campo que cambió. Es de solo lectura: `audit_log` no tiene política de
 * update/delete (inmutable por RLS, no solo por convención — regla 17 de
 * CLAUDE.md).
 */
export async function fetchEditHistory(
  supabase: SupabaseServerClient,
  entidadTipo: string,
  entidadId: string
): Promise<EditLogRow[]> {
  const { data } = await supabase
    .from("audit_log")
    .select("id, campo, valor_anterior, valor_nuevo, changed_at")
    .eq("entidad_tipo", entidadTipo)
    .eq("entidad_id", entidadId)
    .order("changed_at", { ascending: false });

  return data ?? [];
}
