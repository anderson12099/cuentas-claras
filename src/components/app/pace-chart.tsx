"use client";

import * as React from "react";
import type { MonthPace } from "@/lib/analytics";
import { analyticsMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";

/**
 * Gasto acumulado del mes contra un mes típico. Una sola escala; el mes típico
 * va punteado y sin color para que tu línea sea la protagonista. El cursor
 * busca el día más cercano; con teclado se mueve con las flechas.
 */
export function PaceChart({ pace }: { pace: MonthPace }) {
  const { dias, dia, real, tipico } = pace;
  const [hover, setHover] = React.useState<number | null>(null);
  const day = hover ?? dia;

  const max = Math.max(...tipico, ...real, pace.cierre, 1);
  const x = (d: number) => ((d - 1) / (dias - 1)) * 100;
  const y = (v: number) => 100 - (v / max) * 94;
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i + 1)},${y(v)}`).join(" ");
  const line = path(real);
  const valor = real[day - 1];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 rounded bg-primary" aria-hidden="true" />
          {analyticsMessages.pace.thisMonth}
        </span>
        <span className="flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-muted-foreground" aria-hidden="true" />
          {analyticsMessages.pace.typical}
        </span>
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={analyticsMessages.pace.chartLabel}
        aria-valuemin={1}
        aria-valuemax={dias}
        aria-valuenow={day}
        aria-valuetext={analyticsMessages.pace.readout(
          day,
          valor === undefined ? null : formatCurrency(valor),
          formatCurrency(tipico[day - 1])
        )}
        className="relative h-44 cursor-crosshair touch-pan-y rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const d = Math.round(((e.clientX - r.left) / r.width) * (dias - 1)) + 1;
          setHover(Math.min(dias, Math.max(1, d)));
        }}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          setHover(Math.min(dias, Math.max(1, day + step)));
        }}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible text-primary"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="pace-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1="0" x2="100" y1="100" y2="100" className="stroke-border" vectorEffect="non-scaling-stroke" />
          <path d={`${line} L${x(dia)},100 L0,100 Z`} fill="url(#pace-fill)" />
          <path
            d={path(tipico)}
            fill="none"
            className="stroke-muted-foreground"
            strokeWidth="1.5"
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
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
        <span
          className="absolute inset-y-0 w-px bg-border"
          style={{ left: `${x(day)}%` }}
          aria-hidden="true"
        />
        {valor !== undefined && (
          <span
            className="absolute size-2.5 -translate-1/2 rounded-full bg-primary ring-2 ring-card"
            style={{ left: `${x(day)}%`, top: `${y(valor)}%` }}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground" aria-hidden="true">
        <span>1</span>
        <span>{Math.ceil(dias / 2)}</span>
        <span>{dias}</span>
      </div>
      <p className="mt-2 text-sm tabular-nums text-foreground" aria-hidden="true">
        {analyticsMessages.pace.readout(
          day,
          valor === undefined ? null : formatCurrency(valor),
          formatCurrency(tipico[day - 1])
        )}
      </p>
    </div>
  );
}
