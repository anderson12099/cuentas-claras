import { cardMessages } from "@/config/messages";
import type { createClient } from "@/lib/supabase/server";
import { nextMonthISO } from "@/lib/format";
import type { TransactionRow } from "@/components/app/transaction-list";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface TransactionFilters {
  tipo?: string;
  categoria?: string;
  cuenta?: string;
  mes?: string;
  /** Rango [desde, hasta) en AAAA-MM-DD: lo usan los enlaces de Reportes. */
  desde?: string;
  hasta?: string;
  q?: string;
  /** Solo la pantalla, para "Mostrar anulados". El CSV nunca lo pide: exporta solo activos. */
  includeAnulados?: boolean;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 1000; // tope por consulta de la API de Supabase

/** Todas las páginas de `fetchFilteredTransactions`, para que el CSV salga completo. */
export async function fetchAllFilteredTransactions(
  supabase: SupabaseServerClient,
  titularId: string,
  filters: TransactionFilters
): Promise<TransactionRow[]> {
  const all: TransactionRow[] = [];
  for (;;) {
    const page = await fetchFilteredTransactions(supabase, titularId, filters, all.length, PAGE);
    all.push(...page);
    if (page.length < PAGE) return all;
  }
}

/**
 * Movimientos **activos** del titular que cumplen los filtros combinables de
 * `/movimientos` (tipo, categoría, cuenta, mes, texto). Único lugar que arma
 * esta consulta — la usan tanto la página como la exportación CSV (caso de
 * uso 21), para que ambas devuelvan siempre exactamente los mismos datos y
 * nunca se dupliquen (ni se desalineen) los filtros entre las dos.
 *
 * Sin `includeAnulados` nunca incluye movimientos anulados — así el archivo exportado no necesita
 * una columna de estado para "distinguir activos de anulados" (criterio de
 * aceptación del caso 21): todo lo que aparece es, sin ambigüedad, activo.
 */
export async function fetchFilteredTransactions(
  supabase: SupabaseServerClient,
  titularId: string,
  filters: TransactionFilters,
  offset = 0,
  limit = PAGE
): Promise<TransactionRow[]> {
  let query = supabase
    .from("transaction")
    .select(TRANSACTION_COLUMNS)
    .eq("titular_id", titularId)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id") // desempate: sin él, dos páginas podrían repetir u omitir filas
    .range(offset, offset + limit - 1);

  const { tipo, categoria, cuenta, mes, desde, hasta, q, includeAnulados } = filters;
  if (!includeAnulados) query = query.eq("estado", "activo");
  if (tipo === "gasto" || tipo === "ingreso") query = query.eq("tipo", tipo);
  if (categoria) query = query.eq("category_id", categoria);
  if (cuenta) query = query.eq("account_id", cuenta);
  // Rango [mes-01, mes+1-01) — evita problemas de huso horario de comparar por string parcial.
  if (mes) {
    query = query.gte("fecha", `${mes}-01`).lt("fecha", `${nextMonthISO(mes)}-01`);
  }
  if (desde && ISO_DATE.test(desde)) query = query.gte("fecha", desde);
  if (hasta && ISO_DATE.test(hasta)) query = query.lt("fecha", hasta);
  if (q) query = query.ilike("descripcion", `%${q}%`);

  const { data, error } = await query;
  if (error) throw new Error(`No se pudieron leer los movimientos: ${error.message}`);

  return ((data ?? []) as TransactionDbRow[]).map(toTransactionRow);
}

/** Columnas que necesita `TransactionList` (incluye origen para "Ver en …", 0014). */
export const TRANSACTION_COLUMNS =
  "id, tipo, monto, fecha, descripcion, estado, origen_tipo, account_id, category_id, account:account_id(nombre), category:category_id(nombre)";

interface TransactionDbRow {
  id: string;
  tipo: TransactionRow["tipo"];
  monto: number | string;
  fecha: string;
  descripcion: string | null;
  estado: "activo" | "anulado";
  origen_tipo: string | null;
  account_id: string;
  category_id: string | null;
  account: unknown;
  category: unknown;
}

export function toTransactionRow(t: TransactionDbRow): TransactionRow {
  return {
    id: t.id,
    tipo: t.tipo,
    monto: Number(t.monto),
    fecha: t.fecha,
    descripcion: t.descripcion,
    accountName:
      t.origen_tipo === "debt_purchase"
        ? cardMessages.cuentaMovimiento
        : ((t.account as { nombre: string } | null)?.nombre ?? "—"),
    categoryName: (t.category as { nombre: string } | null)?.nombre ?? null,
    accountId: t.account_id,
    categoryId: t.category_id,
    estado: t.estado,
    origenTipo: t.origen_tipo,
  };
}
