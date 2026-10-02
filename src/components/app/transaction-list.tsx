"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { transactionMessages } from "@/config/messages";
import { undoTransaction } from "@/app/(app)/movimientos/transaction-actions";
import { useAmountVisibility } from "@/lib/amount-visibility";
import { cn } from "@/lib/utils";

export interface TransactionRow {
  id: string;
  tipo: "gasto" | "ingreso" | "transferencia" | "ajuste";
  monto: number;
  fecha: string;
  descripcion: string | null;
  accountName: string;
  categoryName: string | null;
}

export function TransactionList({ items }: { items: TransactionRow[] }) {
  const router = useRouter();
  const { hidden: amountsHidden } = useAmountVisibility();
  const [isPending, startTransition] = React.useTransition();
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  function handleUndo(transactionId: string) {
    if (!window.confirm(transactionMessages.list.undoConfirm)) return;
    setError(null);
    setPendingId(transactionId);
    startTransition(async () => {
      const result = await undoTransaction(transactionId);
      setPendingId(null);
      if (!result.success) {
        setError(result.error ?? transactionMessages.list.undoError);
        return;
      }
      router.refresh();
    });
  }

  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        {transactionMessages.empty}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <ul className="divide-y divide-border">
        {items.map((t) => {
          const isIngreso = t.tipo === "ingreso";
          return (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                  isIngreso ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                )}
                aria-hidden="true"
              >
                {isIngreso ? (
                  <ArrowDownLeft className="size-4" />
                ) : (
                  <ArrowUpRight className="size-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {t.descripcion || t.categoryName || (isIngreso ? "Ingreso" : "Gasto")}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {t.accountName} · {formatDate(t.fecha)}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span
                  className={cn(
                    "text-sm font-semibold tabular-nums",
                    isIngreso ? "text-success" : "text-foreground"
                  )}
                  aria-hidden={isIngreso && amountsHidden}
                >
                  {isIngreso && amountsHidden
                    ? "••••••"
                    : `${isIngreso ? "+" : "-"}${formatCurrency(t.monto)}`}
                </span>
                <button
                  type="button"
                  onClick={() => handleUndo(t.id)}
                  disabled={isPending && pendingId === t.id}
                  className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-destructive disabled:opacity-50"
                >
                  {isPending && pendingId === t.id
                    ? transactionMessages.list.undoLoading
                    : transactionMessages.list.undo}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
