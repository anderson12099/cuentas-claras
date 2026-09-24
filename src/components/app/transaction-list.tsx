import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { transactionMessages } from "@/config/messages";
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
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        {transactionMessages.empty}
      </p>
    );
  }

  return (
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
            <span
              className={cn(
                "shrink-0 text-sm font-semibold tabular-nums",
                isIngreso ? "text-success" : "text-foreground"
              )}
            >
              {isIngreso ? "+" : "-"}
              {formatCurrency(t.monto)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
