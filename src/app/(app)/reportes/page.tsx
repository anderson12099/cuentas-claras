import Link from "next/link";
import { ArrowDown, ArrowUp, Download, Lightbulb } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { CategoryDonut } from "@/components/app/category-donut";
import { ReportTabs } from "@/components/app/report-tabs";
import { MonthlyTrend } from "@/components/app/monthly-trend";
import { HideableAmount } from "@/components/app/hideable-amount";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { reportMessages, transactionMessages } from "@/config/messages";
import { formatCurrency, formatDate, formatMonthLabel, todayISO } from "@/lib/format";
import {
  REPORT_RANGES,
  buildInsights,
  buildReport,
  categorySlots,
  pctChange,
  rangeDates,
  type ReportDbRow,
  type ReportRange,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

/**
 * Reportes (docs/05 → Módulo de reportes, caso de uso 19): en qué se va la
 * plata del titular activo. Solo movimientos activos; los pagos de moto,
 * deudas y aportes ya vienen incluidos como gasto (0014).
 */
export default async function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<{ rango?: string }>;
}) {
  const { rango } = await searchParams;
  const range: ReportRange = REPORT_RANGES.find((r) => r === rango) ?? "6m";

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const today = todayISO();
  const { data: primero, error: primeroError } = await supabase
    .from("transaction")
    .select("fecha")
    .eq("titular_id", titular.id)
    .eq("estado", "activo")
    .eq("tipo", "gasto")
    .order("fecha")
    .limit(1)
    .maybeSingle();
  if (primeroError) throw new Error(`No se pudo leer el reporte: ${primeroError.message}`);
  const dates = rangeDates(range, today, primero?.fecha);
  const totals = (from: string | null, to: string | null) =>
    supabase.rpc("expense_report", { p_titular_id: titular.id, p_from: from, p_to: to });

  let topQuery = supabase
    .from("transaction")
    .select("id, monto, fecha, descripcion, category:category_id(nombre)")
    .eq("titular_id", titular.id)
    .eq("estado", "activo")
    .eq("tipo", "gasto")
    .order("monto", { ascending: false })
    .limit(8);
  if (dates.from) topQuery = topQuery.gte("fecha", dates.from);
  if (dates.to) topQuery = topQuery.lt("fecha", dates.to);

  const [current, previous, top, historico] = await Promise.all([
    totals(dates.from, dates.to),
    dates.prev ? totals(dates.prev.from, dates.prev.to) : null,
    topQuery,
    totals(null, null),
  ]);
  const error = current.error ?? previous?.error ?? top.error ?? historico.error;
  if (error) throw new Error(`No se pudo leer el reporte: ${error.message}`);

  const report = buildReport(
    (current.data ?? []) as ReportDbRow[],
    (previous?.data ?? []) as ReportDbRow[],
    dates,
    today.slice(0, 7)
  );
  const insights = buildInsights(report, formatCurrency);
  const mayor = report.categorias[0];
  const slots = categorySlots((historico.data ?? []) as ReportDbRow[]);
  // Los meses anteriores al primer registro no son "gasto cero": no se muestran.
  const meses = report.meses.filter((m) => !primero || m.mes >= primero.fecha.slice(0, 7));

  // Las categorías enlazan a sus movimientos del mismo período del reporte.
  const rangeParams = new URLSearchParams({ tipo: "gasto" });
  if (dates.from) rangeParams.set("desde", dates.from);
  if (dates.to) rangeParams.set("hasta", dates.to);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground lg:text-2xl">
          {reportMessages.title}
        </h1>
        {report.gasto > 0 && (
          <a
            href={`/movimientos/export?${rangeParams}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            <Download className="size-4" aria-hidden="true" />
            {reportMessages.export}
          </a>
        )}
      </div>

      <ReportTabs active="resumen" />

      <nav aria-label={reportMessages.rangeLabel} className="-mx-1 flex gap-2 overflow-x-auto p-1">
        {REPORT_RANGES.map((r) => (
          <Link
            key={r}
            href={`/reportes?rango=${r}`}
            aria-current={r === range ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              r === range
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-foreground hover:bg-muted"
            )}
          >
            {reportMessages.ranges[r]}
          </Link>
        ))}
      </nav>

      {report.gasto <= 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {reportMessages.empty}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <Stat label={reportMessages.total} value={formatCurrency(report.gasto)}>
              <Change now={report.gasto} before={report.prevGasto} suffix={reportMessages.vsPrev} />
            </Stat>
            <Stat
              label={reportMessages.topCategory}
              value={mayor.nombre}
              note={reportMessages.topCategoryNote(
                formatCurrency(mayor.total),
                Math.round(mayor.share * 100)
              )}
            />
            {report.promedioMensual !== null ? (
              <Stat
                label={reportMessages.average}
                value={formatCurrency(report.promedioMensual)}
                note={reportMessages.averageNote}
              />
            ) : (
              <Stat
                label={reportMessages.count}
                value={String(report.movimientos)}
                note={reportMessages.countNote(formatCurrency(report.gasto / report.movimientos))}
              />
            )}
            <Stat
              label={reportMessages.income}
              value={
                <HideableAmount
                  amount={report.ingreso}
                  hideLabel={transactionMessages.summary.hideAmount}
                  showLabel={transactionMessages.summary.showAmount}
                />
              }
            />
          </dl>

          {insights.length > 0 && (
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb className="size-4 text-primary" aria-hidden="true" />
                  {reportMessages.insights}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-2 pl-4 text-sm text-foreground marker:text-muted-foreground">
                  {insights.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>{reportMessages.byCategory}</CardTitle>
                <CardDescription>
                  {report.prevGasto > 0
                    ? reportMessages.byCategoryHelpPrev
                    : reportMessages.byCategoryHelp}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CategoryDonut
                  categorias={report.categorias.map((c) => ({
                    ...c,
                    slot: c.id ? (slots.get(c.id) ?? null) : null,
                  }))}
                  total={report.gasto}
                  linkParams={rangeParams.toString()}
                  showChange={report.prevGasto > 0}
                />
              </CardContent>
            </Card>

            <div className="min-w-0 space-y-6">
              {meses.length > 1 && (
                <Card className="min-w-0">
                  <CardHeader>
                    <CardTitle>{reportMessages.byMonth}</CardTitle>
                    <CardDescription>{reportMessages.byMonthHelp}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <MonthlyTrend
                      meses={meses}
                      currentMonth={today.slice(0, 7)}
                      promedio={report.promedioMensual}
                    />
                    <details className="text-sm">
                      <summary className="min-h-11 cursor-pointer py-3 font-medium text-muted-foreground">
                        {reportMessages.table}
                      </summary>
                      <table className="w-full">
                        <thead className="text-left text-xs text-muted-foreground">
                          <tr>
                            <th className="py-2 font-medium">{reportMessages.month}</th>
                            <th className="py-2 text-right font-medium">{reportMessages.total}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {[...meses].reverse().map((m) => (
                            <tr key={m.mes}>
                              <td className="py-2 text-foreground">{formatMonthLabel(m.mes)}</td>
                              <td className="py-2 text-right tabular-nums text-foreground">
                                {formatCurrency(m.gasto)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </details>
                  </CardContent>
                </Card>
              )}

              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle>{reportMessages.biggest}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ol className="divide-y divide-border">
                    {(top.data ?? []).map((t) => {
                      const categoria = (t.category as unknown as { nombre: string } | null)?.nombre;
                      return (
                        <li key={t.id} className="flex min-w-0 items-center justify-between gap-3 py-2.5">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-foreground">
                              {t.descripcion || categoria || transactionMessages.type.gasto}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {[t.descripcion ? categoria : null, formatDate(t.fecha)]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                            {formatCurrency(Number(t.monto))}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                  <Link
                    href={`/movimientos?${rangeParams}`}
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-2 hover:underline"
                  >
                    {reportMessages.seeAll(report.movimientos)}
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  children,
}: {
  label: string;
  value: React.ReactNode;
  note?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3 lg:p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 min-w-0">
        <span className="block truncate text-lg font-semibold tracking-tight text-foreground lg:text-2xl">
          {value}
        </span>
        {note && <span className="mt-1 block text-xs text-muted-foreground">{note}</span>}
        {children}
      </dd>
    </div>
  );
}

/** Variación del gasto: flecha + texto, nunca solo color. */
function Change({ now, before, suffix }: { now: number; before: number; suffix?: string }) {
  const pct = pctChange(now, before);
  if (pct === null) return null;
  const Icon = pct > 0 ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "mt-1 inline-flex items-center gap-0.5 text-xs font-medium",
        pct > 0 ? "text-warning-text" : pct < 0 ? "text-success" : "text-muted-foreground"
      )}
    >
      {pct !== 0 && <Icon className="size-3 shrink-0" aria-hidden="true" />}
      {reportMessages.change(pct)}
      {suffix ? ` ${suffix}` : ""}
    </span>
  );
}
