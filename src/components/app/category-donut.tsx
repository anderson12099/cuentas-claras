"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { reportMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import { pctChange, type CategoryTotal } from "@/lib/reports";
import { cn } from "@/lib/utils";

const R = 80;
const STROKE = 24;
const GAP = 0.5; // separación entre porciones, en % del anillo (≈2px)
const OTRAS = "otras";

export interface DonutCategory extends CategoryTotal {
  /** Color fijo de la categoría (1-8); null = gris, va agrupada en "Otras". */
  slot: number | null;
}

const colorOf = (slot: number | null) => (slot ? `var(--cat-${slot})` : "var(--cat-none)");

/**
 * Reparto del gasto: dona + lista. La lista lleva nombre, monto y % exactos (la
 * dona sola no sirve para comparar valores parecidos ni depende del color), y
 * señalar una fila o una porción resalta la otra y la muestra en el centro.
 */
export function CategoryDonut({
  categorias,
  total,
  linkParams,
  showChange,
}: {
  categorias: DonutCategory[];
  total: number;
  /** Querystring del período, para abrir los movimientos de cada categoría. */
  linkParams: string;
  showChange: boolean;
}) {
  const [active, setActive] = React.useState<string | null>(null);

  // Las porciones van en el orden de la paleta: es el orden en que los colores
  // vecinos se distinguen también con daltonismo.
  const conColor = categorias
    .filter((c) => c.slot !== null)
    .sort((a, b) => a.slot! - b.slot!)
    .map((c) => ({ key: c.id ?? OTRAS, nombre: c.nombre, total: c.total, slot: c.slot }));
  const grises = categorias.filter((c) => c.slot === null);
  const base = [
    ...conColor,
    ...(grises.length
      ? [
          {
            key: OTRAS,
            nombre: grises.length === 1 ? grises[0].nombre : reportMessages.others,
            total: grises.reduce((s, c) => s + c.total, 0),
            slot: null,
          },
        ]
      : []),
  ];
  const slices = base.map((s, i) => ({
    ...s,
    size: (s.total / total) * 100,
    start: (base.slice(0, i).reduce((acc, x) => acc + x.total, 0) / total) * 100,
  }));
  const current = slices.find((s) => s.key === active);

  return (
    <div
      className="flex flex-col items-center gap-6 sm:flex-row sm:items-start"
      onPointerLeave={() => setActive(null)}
    >
      <div className="relative size-52 shrink-0" aria-hidden="true">
        <svg viewBox="0 0 200 200" className="size-full -rotate-90">
          {slices.map((s) => (
            <circle
              key={s.key}
              cx="100"
              cy="100"
              r={R}
              fill="none"
              pathLength={100}
              stroke={colorOf(s.slot)}
              strokeWidth={s.key === active ? STROKE + 8 : STROKE}
              strokeDasharray={`${slices.length > 1 ? Math.max(0.4, s.size - GAP) : 100} 100`}
              strokeDashoffset={-s.start}
              className={cn(
                "cursor-pointer transition-[stroke-width,opacity] duration-200 motion-reduce:transition-none",
                current && s.key !== active && "opacity-30"
              )}
              onPointerEnter={() => setActive(s.key)}
              onClick={() => setActive(s.key)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-11 flex flex-col items-center justify-center text-center">
          <span className="line-clamp-2 text-xs text-muted-foreground">
            {current?.nombre ?? reportMessages.total}
          </span>
          <span className="text-base font-semibold tracking-tight tabular-nums text-foreground">
            {formatCurrency(current?.total ?? total)}
          </span>
          {current && (
            <span className="text-xs text-muted-foreground">
              {reportMessages.share(Math.round(current.size))}
            </span>
          )}
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-0.5">
        {categorias.map((c) => {
          const key = c.slot === null ? OTRAS : (c.id ?? OTRAS);
          const pct = showChange ? pctChange(c.total, c.prev) : null;
          const Icon = pct !== null && pct > 0 ? ArrowUp : ArrowDown;
          const body = (
            <>
              <span
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: colorOf(c.slot) }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">{c.nombre}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  {reportMessages.share(Math.round(c.share * 100))}
                  {pct !== null && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 font-medium",
                        pct > 0 ? "text-warning-text" : pct < 0 && "text-success"
                      )}
                    >
                      {pct !== 0 && <Icon className="size-3" aria-hidden="true" />}
                      {reportMessages.change(pct)}
                    </span>
                  )}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                {formatCurrency(c.total)}
              </span>
            </>
          );
          const rowClass = cn(
            "flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
            active === key && "bg-muted"
          );
          return (
            <li key={c.id ?? "none"} onPointerEnter={() => setActive(key)}>
              {c.id ? (
                <Link
                  href={`/movimientos?${linkParams}&categoria=${c.id}`}
                  className={rowClass}
                  onFocus={() => setActive(key)}
                  onBlur={() => setActive(null)}
                >
                  {body}
                </Link>
              ) : (
                <div className={rowClass}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
