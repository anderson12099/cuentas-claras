import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface ActiveTitular {
  id: string;
  nombre: string;
}

/**
 * Titular "activo" para esta iteración: el primer titular no archivado del
 * login (por `created_at`). Todavía no hay selector de titular en la UI
 * (docs/09-experiencia-usuario.md §2 lo deja como diseño pendiente) — con un
 * solo titular por login hoy, esto ya cubre el caso real; el día que haya
 * más de uno hay que reemplazar esto por una selección persistida (cookie o
 * columna en `profile`), no inventarla ahora sin uso real que la valide.
 */
export async function getActiveTitular(
  supabase: SupabaseServerClient
): Promise<ActiveTitular | null> {
  const { data, error } = await supabase
    .from("titular")
    .select("id, nombre")
    .eq("estado", "activo")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo obtener el titular activo: ${error.message}`);
  }

  return data;
}
