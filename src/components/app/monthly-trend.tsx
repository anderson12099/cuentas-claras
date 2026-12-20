import Link from "next/link";
import { formatCurrency, formatCurrencyCompact, formatMonthLabel, formatMonthShort } from "@/lib/format";
import { smoothPath } from "@/lib/reports";
import { reportMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

/**
 * Tendencia del gasto mensual: curva con área y línea de promedio. Cada mes es
 * una franja completa que enlaza a sus movimientos y muestra el valor exacto al
 * pasar el mouse o enfocarla; la tabla de la página lo muestra siempre.
 * El SVG se estira al ancho disponible; puntos y textos van en HTML para no
 * deformarse.
 */
export function MonthlyTrend({
  meses,
  currentMonth,
  promedio,
}: {
  meses: { mes: string; gasto: number }[];
  currentMonth: string;
  promedio: number | null;
}) {
  const max = Math.max(...meses.map((m) => m.gasto), promedio ?? 0, 1);
  // Centro de cada franja en x; en y se deja aire arriba para las etiquetas.
  const x = (i: number) => ((i + 0.5) / meses.length) * 100;
  const y = (v: number) => 100 - (v / max) * 82;
  const line = smoothPath(meses.map((m, i) => ({ x: x(i), y: y(m.gasto) })));
  const labelAll = meses.length <= 6;

  return (
    <div>
      {promedio !== null && (
        <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="w-5 border-t-[1.5px] border-dashed border-muted-foreground" aria-hidden="true" />
          {reportMessages.averageLine(formatCurrency(promedio))}
        </p>
      )}
      <div className="overflow-x-auto pt-10">
        <div
          className="relative h-52"
          style={{ minWidth: meses.length > 12 ? meses.length * 36 : undefined }}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-0 h-44 w-full overflow-visible text-primary"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line} L${x(meses.length - 1)},100 L${x(0)},100 Z`} fill="url(#trend-fill)" />
            <line x1="0" y1="100" x2="100" y2="100" className="stroke-border" vectorEffect="non-scaling-stroke" />
            {promedio !== null && (
              <line
                x1="0"
                x2="100"
                y1={y(promedio)}
                y2={y(promedio)}
                className="stroke-muted-foreground"
                strokeWidth="1.5"
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <ul className="absolute inset-0 flex">
            {meses.map((m, i) => {
              const enCurso = m.mes === currentMonth;
              const top = { top: `${y(m.gasto)}%` };
              return (
                <li key={m.mes} className="min-w-0 flex-1">
                  <Link
                    href={`/movimientos?tipo=gasto&mes=${m.mes}`}
                    aria-label={`${formatMonthLabel(m.mes)}: ${formatCurrency(m.gasto)}${enCurso ? ` (${reportMessages.inProgress})` : ""}`}
                    className="group relative block h-full rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="relative block h-44">
                      <span
                        className="absolute inset-y-0 left-1/2 hidden w-px bg-border group-hover:block group-focus-visible:block"
                        aria-hidden="true"
                      />
                      {(labelAll || m.gasto === max) && (
                        <span
                          className="absolute left-1/2 -mt-7 -translate-x-1/2 rounded bg-card/80 px-1 text-[11px] font-medium whitespace-nowrap tabular-nums text-foreground group-hover:invisible group-focus-visible:invisible"
                          style={top}
                        >
                          {formatCurrencyCompact(m.gasto)}
                        </span>
                      )}
                      {/* El mes en curso va hueco: todavía no está cerrado. */}
                      <span
                        className={cn(
                          "absolute left-1/2 size-2.5 -translate-1/2 rounded-full ring-2 transition-transform group-hover:scale-140 group-focus-visible:scale-140 motion-reduce:transition-none",
                          enCurso ? "bg-card ring-primary" : "bg-primary ring-card"
                        )}
                        style={top}
                      />
                      <span
                        className={cn(
                          "pointer-events-none absolute z-10 -mt-14 hidden rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md group-hover:block group-focus-visible:block",
                          i < meses.length / 3
                            ? "left-0"
                            : i >= (meses.length * 2) / 3
                              ? "right-0"
                              : "left-1/2 -translate-x-1/2"
                        )}
                        style={top}
                        aria-hidden="true"
                      >
                        <span className="block font-semibold tabular-nums">{formatCurrency(m.gasto)}</span>
                        <span className="block text-muted-foreground">
                          {formatMonthLabel(m.mes)}
                          {enCurso ? ` · ${reportMessages.inProgress}` : ""}
                        </span>
                      </span>
                    </span>
                    <span className="mt-2 block text-center text-xs text-muted-foreground">
                      {formatMonthShort(m.mes)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
