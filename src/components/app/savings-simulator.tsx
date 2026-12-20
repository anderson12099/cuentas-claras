"use client";

import * as React from "react";
import type { SimCategory } from "@/lib/analytics";
import { analyticsMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";

/**
 * "¿Y si gasto menos en…?": mueve cada categoría y ve cuánto liberas al mes, al
 * año y, si hay una meta activa, en cuánto la alcanzarías. Es una cuenta sobre
 * tus promedios: no guarda nada ni cambia el presupuesto.
 */
export function SavingsSimulator({
  categorias,
  meta,
}: {
  categorias: SimCategory[];
  meta: { nombre: string; restante: number } | null;
}) {
  const [cut, setCut] = React.useState<Record<string, number>>({});
  const libre = categorias.reduce((s, c) => s + (c.mensual * (cut[c.id] ?? 0)) / 100, 0);
  const t = analyticsMessages.sim;

  return (
    <div className="space-y-5">
      <ul className="space-y-4">
        {categorias.map((c) => {
          const pct = cut[c.id] ?? 0;
          return (
            <li key={c.id}>
              <label className="block">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-foreground">{c.nombre}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {pct > 0 ? (
                      <>
                        <s>{formatCurrency(c.mensual)}</s>{" "}
                        <span className="font-semibold text-foreground">
                          {formatCurrency(c.mensual * (1 - pct / 100))}
                        </span>
                      </>
                    ) : (
                      t.perMonth(formatCurrency(c.mensual))
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={pct}
                    onChange={(e) => setCut({ ...cut, [c.id]: Number(e.target.value) })}
                    aria-valuetext={t.cut(pct)}
                    className="h-11 min-w-0 flex-1 cursor-pointer accent-primary"
                  />
                  <span className="w-12 shrink-0 text-right text-sm font-medium tabular-nums text-foreground">
                    {pct > 0 ? `-${pct}%` : "0%"}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className="rounded-xl bg-accent p-4 text-accent-foreground" aria-live="polite">
        {libre > 0 ? (
          <>
            <p className="text-sm">{t.freed}</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {t.perMonth(formatCurrency(libre))}
            </p>
            <p className="mt-1 text-sm">{t.perYear(formatCurrency(libre * 12))}</p>
            {meta && meta.restante > 0 && (
              <p className="mt-1 text-sm">{t.goal(meta.nombre, Math.ceil(meta.restante / libre))}</p>
            )}
          </>
        ) : (
          <p className="text-sm">{t.hint}</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </div>
  );
}
