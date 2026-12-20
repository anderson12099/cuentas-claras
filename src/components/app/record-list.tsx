"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Percent, Pencil } from "lucide-react";
import { formatCurrency, formatDate, formatMonthLabel } from "@/lib/format";
import { recordMessages } from "@/config/messages";
import { useAmountVisibility } from "@/lib/amount-visibility";
import { groupRecordsByMonth, type GroupableRecord } from "@/components/app/record-groups";
import { cn } from "@/lib/utils";

/**
 * Modelo de presentación único de un registro (docs/09 §6.1.4): movimiento,
 * abono de deuda o préstamo, pago o gasto de moto, aporte/retiro de ahorro.
 * Cada módulo sigue con su tabla; solo convierte sus filas a esto.
 */
export interface RecordRow extends GroupableRecord {
  id: string;
  titulo: string;
  /** Línea gris: módulo/origen · cuenta o detalle (la fecha se agrega sola). */
  contexto?: string | null;
  /** Aviso corto bajo el contexto (p. ej. "3 veces lo habitual"). */
  nota?: string;
  /** Monto ocultable con el ojito (ingresos). */
  privado?: boolean;
  /** Registro generado: en vez de editar/anular, enlaza a su origen (R2.12). */
  link?: { href: string; label: string };
}

const MONEY_SIGN = { sale: "-", entra: "+", neutro: "" } as const;

export function signedAmount(row: Pick<RecordRow, "direccion" | "monto">): string {
  return `${MONEY_SIGN[row.direccion]}${formatCurrency(row.monto)}`;
}

/**
 * Lista única de registros: signo −/+ e ícono de dirección siempre,
 * agrupación por mes con neto, anulados tachados detrás de "Mostrar
 * anulados". Tocar una fila activa abre el diálogo de editar/anular del
 * módulo (`onSelect`); una fila generada lleva a su módulo de origen.
 */
export function RecordList({
  items,
  empty,
  onSelect,
  groupByMonth = true,
}: {
  items: RecordRow[];
  empty: string;
  onSelect?: (row: RecordRow) => void;
  groupByMonth?: boolean;
}) {
  const { hidden: amountsHidden } = useAmountVisibility();
  const [showAnulados, setShowAnulados] = React.useState(false);
  const hasAnulados = items.some((r) => r.anulado);
  const groups = groupRecordsByMonth(items, showAnulados);

  return (
    <div className="min-w-0 space-y-2" data-slot="record-list">
      {hasAnulados && (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={showAnulados}
            onChange={(e) => setShowAnulados(e.target.checked)}
            className="size-4 accent-primary"
          />
          {recordMessages.showAnulados}
        </label>
      )}

      {groups.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => {
            const netHidden = amountsHidden && g.items.some((r) => r.privado);
            return (
              <section key={g.monthKey} aria-label={formatMonthLabel(g.monthKey)}>
                {groupByMonth && (
                  <div className="mb-1 flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-semibold text-foreground">
                      {formatMonthLabel(g.monthKey)}
                    </h3>
                    <span className="truncate text-xs text-muted-foreground tabular-nums">
                      {recordMessages.monthNet}:{" "}
                      {netHidden
                        ? "••••••"
                        : `${g.subtotal < 0 ? "-" : g.subtotal > 0 ? "+" : ""}${formatCurrency(Math.abs(g.subtotal))}`}
                    </span>
                  </div>
                )}
                <ul className="divide-y divide-border">
                  {g.items.map((row) => (
                    <li key={row.id}>
                      <RecordRowView
                        row={row}
                        amountHidden={amountsHidden && !!row.privado}
                        onSelect={onSelect}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RecordRowView({
  row,
  amountHidden,
  onSelect,
}: {
  row: RecordRow;
  amountHidden: boolean;
  onSelect?: (row: RecordRow) => void;
}) {
  const Icon =
    row.direccion === "entra" ? ArrowDownLeft : row.direccion === "sale" ? ArrowUpRight : Percent;

  const content = (
    <>
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          row.direccion === "entra" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
        )}
        aria-hidden="true"
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-sm font-medium text-foreground",
            row.anulado && "line-through"
          )}
        >
          {row.titulo}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {row.anulado && (
            <span className="mr-1 rounded bg-muted px-1 font-medium text-foreground">
              {recordMessages.anuladoBadge}
            </span>
          )}
          {row.contexto ? `${row.contexto} · ` : ""}
          {formatDate(row.fecha)}
        </span>
        {row.nota && !row.anulado && (
          <span className="block truncate text-xs font-medium text-warning-text">{row.nota}</span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span
          className={cn(
            "text-sm font-semibold tabular-nums",
            row.anulado && "line-through",
            row.direccion === "entra"
              ? "text-success"
              : row.direccion === "neutro"
                ? "text-muted-foreground"
                : "text-foreground"
          )}
          aria-hidden={amountHidden || undefined}
        >
          {amountHidden ? "••••••" : signedAmount(row)}
        </span>
        {row.link && !row.anulado && (
          <span className="flex items-center text-xs font-medium text-primary">
            {row.link.label}
            <ChevronRight className="size-3" aria-hidden="true" />
          </span>
        )}
      </span>
      {!row.link && onSelect && !row.anulado && (
        <span className="shrink-0 text-muted-foreground" aria-hidden="true">
          <Pencil className="size-3.5" />
        </span>
      )}
    </>
  );

  const rowClass = "flex min-h-14 w-full min-w-0 items-center gap-3 py-2.5 text-left";

  if (row.anulado) {
    return <div className={cn(rowClass, "opacity-60")}>{content}</div>;
  }
  if (row.link) {
    return (
      <Link
        href={row.link.href}
        className={cn(rowClass, "rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50")}
      >
        {content}
      </Link>
    );
  }
  if (onSelect) {
    return (
      <button
        type="button"
        onClick={() => onSelect(row)}
        aria-haspopup="dialog"
        className={cn(
          rowClass,
          "rounded-lg outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
        )}
      >
        {content}
        <span className="sr-only">{recordMessages.openActions(row.titulo)}</span>
      </button>
    );
  }
  return <div className={rowClass}>{content}</div>;
}
