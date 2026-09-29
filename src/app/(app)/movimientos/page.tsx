import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { TransactionList, type TransactionRow } from "@/components/app/transaction-list";
import { transactionMessages } from "@/config/messages";
import { formatCurrency, formatMonthLabel, nextMonthISO } from "@/lib/format";

interface SearchParams {
  tipo?: string;
  categoria?: string;
  cuenta?: string;
  mes?: string;
  q?: string;
}

export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { tipo, categoria, cuenta, mes, q } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const titular = await getActiveTitular(supabase);

  if (!user || !titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const [{ data: accounts }, { data: categories }] = await Promise.all([
    supabase.from("account").select("id, nombre").eq("titular_id", titular.id).order("nombre"),
    supabase.from("category").select("id, nombre").eq("user_id", user.id).order("nombre"),
  ]);

  let query = supabase
    .from("transaction")
    .select(
      "id, tipo, monto, fecha, descripcion, account:account_id(nombre), category:category_id(nombre)"
    )
    .eq("titular_id", titular.id)
    .eq("estado", "activo")
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);

  if (tipo === "gasto" || tipo === "ingreso") query = query.eq("tipo", tipo);
  if (categoria) query = query.eq("category_id", categoria);
  if (cuenta) query = query.eq("account_id", cuenta);
  // Rango [mes-01, mes+1-01) — evita problemas de huso horario de comparar por string parcial.
  if (mes) {
    query = query.gte("fecha", `${mes}-01`).lt("fecha", `${nextMonthISO(mes)}-01`);
  }
  if (q) query = query.ilike("descripcion", `%${q}%`);

  const { data: transactions } = await query;

  const items: TransactionRow[] = (transactions ?? []).map((t) => ({
    id: t.id,
    tipo: t.tipo,
    monto: Number(t.monto),
    fecha: t.fecha,
    descripcion: t.descripcion,
    accountName: (t.account as unknown as { nombre: string } | null)?.nombre ?? "—",
    categoryName: (t.category as unknown as { nombre: string } | null)?.nombre ?? null,
  }));

  // Resumen del conjunto filtrado — independiente del saldo de cuenta (saldo_inicial):
  // esto es "cuánto gasté/ingresé en este período", no "cuánta plata tengo".
  const totalGastos = items.filter((t) => t.tipo === "gasto").reduce((s, t) => s + t.monto, 0);
  const totalIngresos = items
    .filter((t) => t.tipo === "ingreso")
    .reduce((s, t) => s + t.monto, 0);

  const gastosPorCategoria = new Map<string, number>();
  for (const t of items) {
    if (t.tipo !== "gasto") continue;
    const key = t.categoryName ?? "Sin categoría";
    gastosPorCategoria.set(key, (gastosPorCategoria.get(key) ?? 0) + t.monto);
  }
  const topCategorias = [...gastosPorCategoria.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  // Agrupar por mes (YYYY-MM) para que el listado siempre muestre a qué mes
  // pertenece cada bloque, incluso cuando no se filtra por un mes específico.
  const groups: { monthKey: string; items: TransactionRow[] }[] = [];
  for (const t of items) {
    const monthKey = t.fecha.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.monthKey === monthKey) {
      last.items.push(t);
    } else {
      groups.push({ monthKey, items: [t] });
    }
  }

  const hasFilters = Boolean(tipo || categoria || cuenta || mes || q);
  const selectClass =
    "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">Movimientos</h1>

      {/* Filtros combinables vía querystring — sin JS, funciona con
          navegación normal y es fácil de enlazar (docs/09-experiencia-usuario.md §3.2). */}
      <form className="flex flex-wrap items-center gap-2" method="get">
        <select name="tipo" defaultValue={tipo ?? ""} className={selectClass}>
          <option value="">{transactionMessages.filters.all}</option>
          <option value="gasto">{transactionMessages.type.gasto}</option>
          <option value="ingreso">{transactionMessages.type.ingreso}</option>
        </select>

        <select name="categoria" defaultValue={categoria ?? ""} className={selectClass}>
          <option value="">{transactionMessages.filters.category}</option>
          {(categories ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>

        <select name="cuenta" defaultValue={cuenta ?? ""} className={selectClass}>
          <option value="">{transactionMessages.filters.account}</option>
          {(accounts ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>

        <input
          type="month"
          name="mes"
          defaultValue={mes ?? ""}
          aria-label={transactionMessages.filters.month}
          title={mes ? undefined : transactionMessages.filters.allMonths}
          className={selectClass}
        />

        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder={transactionMessages.filters.searchPlaceholder}
          className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />

        <button
          type="submit"
          className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/80"
        >
          {transactionMessages.filters.apply}
        </button>
        {hasFilters && (
          <a
            href="/movimientos"
            className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            {transactionMessages.filters.clear}
          </a>
        )}
      </form>

      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border p-3">
            <p className="text-xs text-muted-foreground">
              {transactionMessages.summary.totalGastos}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {formatCurrency(totalGastos)}
            </p>
          </div>
          <div className="rounded-xl border border-border p-3">
            <p className="text-xs text-muted-foreground">
              {transactionMessages.summary.totalIngresos}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-success">
              {formatCurrency(totalIngresos)}
            </p>
          </div>
        </div>
      )}

      {topCategorias.length > 0 && (
        <div className="rounded-xl border border-border p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {transactionMessages.summary.byCategory}
          </p>
          <ul className="space-y-1.5">
            {topCategorias.map(([nombre, total]) => (
              <li key={nombre} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-foreground">{nombre}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatCurrency(total)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {groups.length === 0 ? (
        <TransactionList items={[]} />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.monthKey}>
              <h2 className="mb-1 text-sm font-semibold text-foreground">
                {formatMonthLabel(g.monthKey)}
              </h2>
              <TransactionList items={g.items} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
