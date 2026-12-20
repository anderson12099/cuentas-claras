import { Download } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { TransactionList, type TransactionRow } from "@/components/app/transaction-list";
import { HideableAmount } from "@/components/app/hideable-amount";
import { fetchAllFilteredTransactions } from "@/lib/transactions";
import { SpendCalendar } from "@/components/app/spend-calendar";
import { unusualExpenses } from "@/lib/analytics";
import { addMonths } from "@/lib/reports";
import { analyticsMessages, transactionMessages } from "@/config/messages";
import { formatCurrency, formatDate, todayISO } from "@/lib/format";

interface SearchParams {
  tipo?: string;
  categoria?: string;
  cuenta?: string;
  mes?: string;
  desde?: string;
  hasta?: string;
  q?: string;
}

/** Solo fechas reales AAAA-MM-DD; lo demás de la URL se ignora. */
const isoDate = (v: string | undefined) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined;

export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { tipo, categoria, cuenta, mes, q, ...rango } = await searchParams;
  const desde = isoDate(rango.desde);
  const hasta = isoDate(rango.hasta);
  // `hasta` es exclusivo: se muestra el último día incluido.
  const rangeLabel =
    desde || hasta
      ? transactionMessages.filters.range(
          desde ? formatDate(desde) : null,
          formatDate(
            hasta
              ? new Date(Date.parse(hasta) - 86_400_000).toISOString().slice(0, 10)
              : todayISO()
          )
        )
      : null;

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

  // Incluye anulados solo para "Mostrar anulados" de la lista; los totales
  // usan únicamente los activos.
  const hoy = todayISO();
  const mesCalendario = mes || desde?.slice(0, 7) || hoy.slice(0, 7);
  const [movimientos, historial, gastosCalendario] = await Promise.all([
    fetchAllFilteredTransactions(supabase, titular.id, {
    tipo,
    categoria,
    cuenta,
    mes,
    desde,
    hasta,
    q,
    includeAnulados: true,
  }),
    // Referencia de "lo habitual": los últimos 6 meses y el actual.
    fetchAllFilteredTransactions(supabase, titular.id, {
      tipo: "gasto",
      desde: `${addMonths(hoy.slice(0, 7), -6)}-01`,
    }),
    tipo === "ingreso"
      ? []
      : fetchAllFilteredTransactions(supabase, titular.id, {
          tipo: "gasto",
          categoria,
          cuenta,
          q,
          mes: mesCalendario,
        }),
  ]);
  const inusuales = new Map(
    unusualExpenses(
      movimientos.filter((t) => t.tipo === "gasto" && t.estado !== "anulado"),
      historial
    ).map((u) => [u.gasto.id, u.veces])
  );
  const items: TransactionRow[] = movimientos.map((t) => {
    const veces = inusuales.get(t.id);
    return veces
      ? {
          ...t,
          nota: analyticsMessages.unusual.badge(
            veces.toLocaleString("es-CO", { maximumFractionDigits: 1 })
          ),
        }
      : t;
  });
  const activos = items.filter((t) => t.estado !== "anulado");

  // Resumen del conjunto filtrado — independiente del saldo de cuenta (saldo_inicial):
  // esto es "cuánto gasté/ingresé en este período", no "cuánta plata tengo".
  const totalGastos = activos.filter((t) => t.tipo === "gasto").reduce((s, t) => s + t.monto, 0);
  const totalIngresos = activos
    .filter((t) => t.tipo === "ingreso")
    .reduce((s, t) => s + t.monto, 0);

  const gastosPorCategoria = new Map<string, number>();
  for (const t of activos) {
    if (t.tipo !== "gasto") continue;
    const key = t.categoryName ?? "Sin categoría";
    gastosPorCategoria.set(key, (gastosPorCategoria.get(key) ?? 0) + t.monto);
  }
  const topCategorias = [...gastosPorCategoria.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const hasFilters = Boolean(tipo || categoria || cuenta || mes || desde || hasta || q);
  const selectClass =
    "h-11 max-w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-sm lg:w-full";

  // El export respeta exactamente los filtros activos (mismos parámetros que
  // ya trae la URL de la página) — así el CSV siempre coincide con lo que se
  // está viendo en pantalla.
  const exportParams = new URLSearchParams();
  if (tipo) exportParams.set("tipo", tipo);
  if (categoria) exportParams.set("categoria", categoria);
  if (cuenta) exportParams.set("cuenta", cuenta);
  if (mes) exportParams.set("mes", mes);
  if (desde) exportParams.set("desde", desde);
  if (hasta) exportParams.set("hasta", hasta);
  if (q) exportParams.set("q", q);
  const exportHref = `/movimientos/export${exportParams.size > 0 ? `?${exportParams.toString()}` : ""}`;

  const calendario = (
    <SpendCalendar
      rows={gastosCalendario}
      month={mesCalendario}
      params={{ tipo: "gasto", categoria, cuenta, q }}
      selected={rangeLabel === (desde && formatDate(desde)) ? desde : undefined}
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Movimientos</h1>
        {activos.length > 0 && (
          <a
            href={exportHref}
            className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            <Download className="size-3.5" aria-hidden="true" />
            {transactionMessages.filters.export}
          </a>
        )}
      </div>

      {/* Filtros combinables vía querystring — sin JS, funciona con
          navegación normal y es fácil de enlazar (docs/09-experiencia-usuario.md §3.2). */}
      {/* Escritorio (lg): filtros y resumen en una columna lateral, lista al lado. */}
      <div className="space-y-4 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-8 lg:space-y-0">
      <aside className="space-y-4 lg:sticky lg:top-8">
      <form className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch" method="get">
        <select name="tipo" defaultValue={tipo ?? ""} aria-label={transactionMessages.filters.type} className={selectClass}>
          <option value="">{transactionMessages.filters.all}</option>
          <option value="gasto">{transactionMessages.type.gasto}</option>
          <option value="ingreso">{transactionMessages.type.ingreso}</option>
        </select>

        <select name="categoria" defaultValue={categoria ?? ""} aria-label={transactionMessages.filters.category} className={selectClass}>
          <option value="">{transactionMessages.filters.category}</option>
          {(categories ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>

        <select name="cuenta" defaultValue={cuenta ?? ""} aria-label={transactionMessages.filters.account} className={selectClass}>
          <option value="">{transactionMessages.filters.account}</option>
          {(accounts ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>

        {/* Rango que llega desde Reportes; "Limpiar" vuelve al filtro por mes. */}
        {rangeLabel ? (
          <p className="w-full text-sm text-muted-foreground">
            {rangeLabel}
            {desde && <input type="hidden" name="desde" value={desde} />}
            {hasta && <input type="hidden" name="hasta" value={hasta} />}
          </p>
        ) : (
          <input
            type="month"
            name="mes"
            defaultValue={mes ?? ""}
            aria-label={transactionMessages.filters.month}
            title={mes ? undefined : transactionMessages.filters.allMonths}
            className={selectClass}
          />
        )}

        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder={transactionMessages.filters.searchPlaceholder}
          aria-label={transactionMessages.filters.search}
          className="h-11 min-w-40 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-base md:h-9 md:text-sm lg:flex-none outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />

        <button
          type="submit"
          className="h-11 rounded-lg bg-primary px-3 text-sm font-medium md:h-9 text-primary-foreground hover:bg-primary/80"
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

      {activos.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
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
            <HideableAmount
              amount={totalIngresos}
              className="mt-1 text-lg font-semibold tabular-nums text-success"
              hideLabel={transactionMessages.summary.hideAmount}
              showLabel={transactionMessages.summary.showAmount}
            />
          </div>
        </div>
      )}

      {/* En celular va plegado: la lista es lo primero. */}
      {gastosCalendario.length > 0 && (
        <>
          <details className="lg:hidden">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-foreground">
              {analyticsMessages.calendar.show}
            </summary>
            {calendario}
          </details>
          <div className="hidden lg:block">{calendario}</div>
        </>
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

      </aside>

      <div className="min-w-0">
        <TransactionList items={items} />
      </div>
      </div>
    </div>
  );
}
