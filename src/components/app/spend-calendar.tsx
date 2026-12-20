import Link from "next/link";
import { spendCalendar, type Gasto } from "@/lib/analytics";
import { analyticsMessages } from "@/config/messages";
import { formatCurrency, formatDate, formatMonthLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Un solo tono, de claro a intenso (por cuartiles). */
export const HEAT = [
  "bg-muted/60 text-muted-foreground",
  "bg-primary/15 text-foreground",
  "bg-primary/30 text-foreground",
  "bg-primary/50 text-foreground",
  "bg-primary text-primary-foreground",
] as const;

const nextDay = (iso: string) =>
  new Date(Date.parse(iso) + 86_400_000).toISOString().slice(0, 10);

/** Calendario de calor del gasto diario: tocar un día filtra la lista a ese día. */
export function SpendCalendar({
  rows,
  month,
  params,
  selected,
}: {
  rows: Gasto[];
  month: string;
  /** Filtros activos que el enlace de cada día debe conservar. */
  params: Record<string, string | undefined>;
  selected?: string;
}) {
  const { offset, days } = spendCalendar(rows, month);
  const conGasto = days.filter((d) => d.total > 0);
  if (conGasto.length === 0) return null;
  const top = conGasto.reduce((a, b) => (b.total > a.total ? b : a));

  const href = (fecha: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    q.set("desde", fecha);
    q.set("hasta", nextDay(fecha));
    return `/movimientos?${q}`;
  };

  return (
    <section className="rounded-xl border border-border p-3">
      <h2 className="text-sm font-medium text-foreground">
        {analyticsMessages.calendar.title(formatMonthLabel(month))}
      </h2>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-xs">
        {analyticsMessages.weekdays.map((d) => (
          <span key={d} className="py-1 text-muted-foreground" title={d} aria-hidden="true">
            {d[0].toUpperCase()}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`v${i}`} />
        ))}
        {days.map((d) => {
          const cls = cn(
            "flex h-9 items-center justify-center rounded-md tabular-nums",
            HEAT[d.nivel],
            d.fecha === selected && "ring-2 ring-foreground ring-offset-1 ring-offset-background"
          );
          const num = Number(d.fecha.slice(8));
          return d.total > 0 ? (
            <Link
              key={d.fecha}
              href={href(d.fecha)}
              aria-label={`${formatDate(d.fecha)}: ${formatCurrency(d.total)}`}
              aria-current={d.fecha === selected ? "date" : undefined}
              title={formatCurrency(d.total)}
              className={cn(
                cls,
                "font-medium outline-none hover:ring-2 hover:ring-ring focus-visible:ring-3 focus-visible:ring-ring"
              )}
            >
              {num}
            </Link>
          ) : (
            <span key={d.fecha} className={cls}>
              {num}
            </span>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {analyticsMessages.calendar.summary(
          formatDate(top.fecha),
          formatCurrency(top.total),
          conGasto.length
        )}
      </p>
    </section>
  );
}
