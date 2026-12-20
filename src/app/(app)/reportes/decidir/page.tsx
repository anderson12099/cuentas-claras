import Link from "next/link";
import { CalendarDays, Coins, Repeat, TriangleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { fetchAllFilteredTransactions } from "@/lib/transactions";
import { PaceChart } from "@/components/app/pace-chart";
import { ReportTabs } from "@/components/app/report-tabs";
import { SavingsSimulator } from "@/components/app/savings-simulator";
import { HEAT } from "@/components/app/spend-calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { analyticsMessages, reportMessages } from "@/config/messages";
import { formatCurrency, formatDate, formatMonthLabel, todayISO } from "@/lib/format";
import { addMonths } from "@/lib/reports";
import {
  SMALL_MAX,
  monthPace,
  recurringExpenses,
  simCategories,
  smallPurchases,
  unusualExpenses,
  weekdayAverages,
} from "@/lib/analytics";
import { cn } from "@/lib/utils";

const t = analyticsMessages;

/** Reportes → Para decidir: qué viene este mes, qué pasaría si recortas y qué mirar. */
export default async function DecidirPage() {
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
  const mes = today.slice(0, 7);
  // Seis meses cerrados + el actual: suficiente para un patrón y refleja tu vida de hoy.
  const [gastos, sistemaRes, metaRes] = await Promise.all([
    fetchAllFilteredTransactions(supabase, titular.id, {
      tipo: "gasto",
      desde: `${addMonths(mes, -6)}-01`,
      hasta: `${addMonths(mes, 1)}-01`,
    }),
    supabase.from("category").select("id").eq("sistema", true),
    supabase
      .from("savings_goal")
      .select("nombre, monto_objetivo, total_ahorrado")
      .eq("titular_id", titular.id)
      .eq("estado", "activa")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const error = sistemaRes.error ?? metaRes.error;
  if (error) throw new Error(`No se pudo leer el análisis: ${error.message}`);

  const delMes = gastos.filter((g) => g.fecha.startsWith(mes) && g.fecha <= today);
  const pace = monthPace(gastos, today);
  const categorias = simCategories(gastos, today, new Set((sistemaRes.data ?? []).map((c) => c.id)));
  const meta = metaRes.data && {
    nombre: metaRes.data.nombre,
    restante: Number(metaRes.data.monto_objetivo) - Number(metaRes.data.total_ahorrado),
  };
  const repetidos = recurringExpenses(gastos, today);
  const chicas = smallPurchases(delMes);
  const inusuales = unusualExpenses(delMes, gastos);
  const semana = weekdayAverages(gastos, today);
  const topDia = semana ? semana.indexOf(Math.max(...semana)) : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-foreground lg:text-2xl">
        {reportMessages.title}
      </h1>
      <ReportTabs active="decidir" />

      {gastos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t.empty}
        </p>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>{t.pace.title(formatMonthLabel(mes))}</CardTitle>
                <CardDescription>
                  {pace ? t.pace.basis(pace.mesesBase) : t.pace.noBasis}
                </CardDescription>
              </CardHeader>
              {pace && (
                <CardContent className="space-y-5">
                  <div>
                    <p className="text-sm text-muted-foreground">{t.pace.close}</p>
                    <p className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                      {formatCurrency(pace.cierre)}
                    </p>
                    <p className="mt-1 text-sm text-foreground">
                      {t.pace.status(
                        formatCurrency(pace.llevas),
                        formatCurrency(Math.abs(pace.llevas - pace.tipico[pace.dia - 1])),
                        Math.sign(Math.round(pace.llevas - pace.tipico[pace.dia - 1]))
                      )}
                    </p>
                    {pace.max - pace.min >= 1 && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t.pace.range(formatCurrency(pace.min), formatCurrency(pace.max))}
                      </p>
                    )}
                  </div>
                  <PaceChart pace={pace} />
                </CardContent>
              )}
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>{t.sim.title}</CardTitle>
                <CardDescription>{t.sim.help}</CardDescription>
              </CardHeader>
              <CardContent>
                {categorias.length > 0 ? (
                  <SavingsSimulator categorias={categorias} meta={meta} />
                ) : (
                  <p className="text-sm text-muted-foreground">{t.sim.empty}</p>
                )}
              </CardContent>
            </Card>
          </div>

          <section>
            <h2 className="mb-3 text-sm font-semibold text-foreground">{t.signals}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Signal icon={TriangleAlert} title={t.unusual.title}>
                {inusuales.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t.unusual.none}</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {inusuales.slice(0, 4).map(({ gasto, habitual }) => (
                      <li key={gasto.id}>
                        <Link
                          href={`/movimientos?tipo=gasto&mes=${mes}&categoria=${gasto.categoryId}`}
                          className="flex min-h-14 items-center justify-between gap-3 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-foreground">
                              {gasto.descripcion || gasto.categoryName}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {formatDate(gasto.fecha)} ·{" "}
                              {t.unusual.usual(gasto.categoryName ?? "", formatCurrency(habitual))}
                            </span>
                          </span>
                          <Money value={gasto.monto} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Signal>

              <Signal icon={Repeat} title={t.recurring.title}>
                {repetidos.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t.recurring.none}</p>
                ) : (
                  <>
                    <p className="text-sm text-foreground">
                      {t.recurring.total(
                        formatCurrency(repetidos.reduce((s, r) => s + r.mensual, 0))
                      )}
                    </p>
                    <ul className="mt-1 divide-y divide-border">
                      {repetidos.slice(0, 5).map((r) => (
                        <li key={r.nombre} className="flex min-h-12 items-center justify-between gap-3 py-2">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-foreground">
                              {r.nombre}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                              {t.recurring.months(r.meses)}
                            </span>
                          </span>
                          <Money value={r.mensual} />
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Signal>

              <Signal icon={Coins} title={t.small.title}>
                {chicas.cantidad === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t.small.none(formatCurrency(SMALL_MAX))}
                  </p>
                ) : (
                  <>
                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                      {formatCurrency(chicas.total)}
                    </p>
                    <p className="mt-1 text-sm text-foreground">
                      {t.small.summary(
                        chicas.cantidad,
                        formatCurrency(SMALL_MAX),
                        Math.round(chicas.share * 100)
                      )}
                    </p>
                  </>
                )}
              </Signal>

              <Signal icon={CalendarDays} title={t.week.title}>
                {!semana ? (
                  <p className="text-sm text-muted-foreground">{t.week.none}</p>
                ) : (
                  <>
                    <p className="text-sm text-foreground">
                      {t.week.summary(t.weekdays[topDia], formatCurrency(semana[topDia]))}
                    </p>
                    <ul className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
                      {semana.map((v, i) => (
                        <li
                          key={t.weekdays[i]}
                          title={formatCurrency(v)}
                          className={cn(
                            "flex h-12 items-center justify-center rounded-md font-medium",
                            HEAT[v <= 0 ? 0 : Math.max(1, Math.ceil((v / semana[topDia]) * 4))]
                          )}
                        >
                          <span aria-hidden="true">{t.weekdays[i].slice(0, 3)}</span>
                          <span className="sr-only">
                            {t.weekdays[i]}: {formatCurrency(v)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Signal>
            </div>
          </section>

          <p className="text-xs text-muted-foreground">{t.disclaimer}</p>
        </>
      )}
    </div>
  );
}

function Signal({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article className="min-w-0 rounded-xl border border-border bg-card p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="size-4 text-primary" aria-hidden="true" />
        {title}
      </h3>
      {children}
    </article>
  );
}

function Money({ value }: { value: number }) {
  return (
    <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
      {formatCurrency(value)}
    </span>
  );
}
