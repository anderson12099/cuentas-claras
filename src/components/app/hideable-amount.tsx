"use client";

import { Eye, EyeOff } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { useAmountVisibility } from "@/lib/amount-visibility";

/**
 * Monto que se puede ocultar con un "ojito" — pedido del usuario para
 * "Total ingresos" en /movimientos (puede estar viendo la pantalla con
 * alguien al lado y no querer mostrar ese valor). Solo oculta la
 * presentación: el cálculo sigue haciéndose en backend como siempre: este
 * componente recibe el total ya calculado y únicamente decide si lo
 * muestra o lo tapa con "••••••".
 *
 * El estado "oculto" es compartido (`useAmountVisibility`) con los montos
 * de cada movimiento de tipo ingreso en la lista de abajo (`TransactionList`)
 * — un solo ojito controla toda la pantalla.
 */
export function HideableAmount({
  amount,
  className,
  hideLabel,
  showLabel,
}: {
  amount: number;
  className?: string;
  hideLabel: string;
  showLabel: string;
}) {
  const { hidden, toggle } = useAmountVisibility();

  return (
    <span className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
      <span aria-hidden={hidden}>{hidden ? "••••••" : formatCurrency(amount)}</span>
      <button
        type="button"
        onClick={toggle}
        aria-label={hidden ? showLabel : hideLabel}
        aria-pressed={hidden}
        className="shrink-0 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 rounded"
      >
        {hidden ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </button>
    </span>
  );
}
