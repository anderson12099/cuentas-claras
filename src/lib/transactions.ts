import type { createClient } from "@/lib/supabase/server";
import { nextMonthISO } from "@/lib/format";
import type { TransactionRow } from "@/components/app/transaction-list";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface TransactionFilters {
  tipo?: string;
  categoria?: string;
  cuenta?: string;
  mes?: string;
  q?: string;
}

/**
 * Movimientos **activos** del titular que cumplen los filtros combinables de
 * `/movimientos` (tipo, categoría, cuenta, mes, texto). Único lugar que arma
 * esta consulta — la usan tanto la página como la exportación CSV (caso de
 * uso 21), para que ambas devuelvan siempre exactamente los mismos datos y
 * nunca se dupliquen (ni se desalineen) los filtros entre las dos.
 *
 * Nunca incluye movimientos anulados — así el archivo exportado no necesita
 * una columna de estado para "distinguir activos de anulados" (criterio de
 * aceptación del caso 21): todo lo que aparece es, sin ambigüedad, activo.
 */
export async function fetchFilteredTransactions(
  supabase: SupabaseServerClient,
  titularId: string,
  filters: TransactionFilters
): Promise<TransactionRow[]> {
  let query = supabase
    .from("transaction")
    .select(
      "id, tipo, monto, fecha, descripcion, account:account_id(nombre), category:category_id(nombre)"
    )
    .eq("titular_id", titularId)
    .eq("estado", "activo")
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);

  const { tipo, categoria, cuenta, mes, q } = filters;
  if (tipo === "gasto" || tipo === "ingreso") query = query.eq("tipo", tipo);
  if (categoria) query = query.eq("category_id", categoria);
  if (cuenta) query = query.eq("account_id", cuenta);
  // Rango [mes-01, mes+1-01) — evita problemas de huso horario de comparar por string parcial.
  if (mes) {
    query = query.gte("fecha", `${mes}-01`).lt("fecha", `${nextMonthISO(mes)}-01`);
  }
  if (q) query = query.ilike("descripcion", `%${q}%`);

  const { data } = await query;

  return (data ?? []).map((t) => ({
    id: t.id,
    tipo: t.tipo,
    monto: Number(t.monto),
    fecha: t.fecha,
    descripcion: t.descripcion,
    accountName: (t.account as unknown as { nombre: string } | null)?.nombre ?? "—",
    categoryName: (t.category as unknown as { nombre: string } | null)?.nombre ?? null,
  }));
}
