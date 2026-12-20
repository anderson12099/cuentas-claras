"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { RegisterRecordButton } from "@/components/app/record-form";
import { registerDebtPayment, undoDebtPayment } from "@/app/(app)/deudas/actions";
import { cardMessages, debtMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import { RegisterPurchaseButton, type LinkableLoan } from "@/components/app/card-purchase";
import { cn } from "@/lib/utils";

export interface DebtCardData {
  id: string;
  acreedor: string;
  descripcion: string | null;
  monto_inicial: number;
  saldo_pendiente: number;
  cuota_pactada: number | null;
  frecuencia: string | null;
  /** Días hasta el vencimiento (negativo = vencida); null si no tiene fecha. */
  dias: number | null;
  es_tarjeta: boolean;
  comprasMes: number;
  pagosMes: number;
}

/** Deuda activa: cuánto falta, cuándo vence y abonar sin salir de la lista. */
export function DebtCard({ debt, loans }: { debt: DebtCardData; loans: LinkableLoan[] }) {
  const pagado = Math.max(0, debt.monto_inicial - debt.saldo_pendiente);
  const pct =
    debt.monto_inicial > 0 ? Math.min(100, Math.round((pagado / debt.monto_inicial) * 100)) : 0;
  const { dias } = debt;
  const frecuencia = debtMessages.frequency[debt.frecuencia as keyof typeof debtMessages.frequency];

  return (
    <li className="flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <Link
        href={`/deudas/${debt.id}`}
        className="group -m-2 block min-w-0 rounded-lg p-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1 text-base font-semibold text-foreground">
            <span className="truncate group-hover:underline">{debt.acreedor}</span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </span>
          {dias !== null && (
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                dias < 0
                  ? "bg-destructive/10 text-destructive"
                  : dias <= 7
                    ? "bg-warning/15 text-warning-text"
                    : "bg-muted text-muted-foreground"
              )}
            >
              {debtMessages.due(dias)}
            </span>
          )}
        </span>

        {debt.descripcion && (
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">
            {debt.descripcion}
          </span>
        )}

        <span className="mt-3 block text-2xl font-semibold tracking-tight tabular-nums text-foreground">
          {formatCurrency(debt.saldo_pendiente)}
        </span>
        <span className="block text-xs text-muted-foreground">
          {debt.es_tarjeta ? cardMessages.debes : debtMessages.detail.saldoPendiente}
        </span>

        {debt.es_tarjeta ? (
          <span className="mt-3 block text-xs text-muted-foreground">
            {cardMessages.mes(formatCurrency(debt.comprasMes), formatCurrency(debt.pagosMes))}
          </span>
        ) : (
          <>
        <span
          className="mt-3 block h-2 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label={debtMessages.paidShare}
        >
          <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </span>
        <span className="mt-1.5 flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            {debtMessages.progress(formatCurrency(pagado), formatCurrency(debt.monto_inicial))}
          </span>
          <span className="tabular-nums">{pct}%</span>
        </span>
        {debt.cuota_pactada !== null && (
          <span className="mt-2 block text-xs text-muted-foreground">
            {debtMessages.detail.cuotaPactada}: {formatCurrency(debt.cuota_pactada)}
            {frecuencia ? ` · ${frecuencia}` : ""}
          </span>
        )}
          </>
        )}
      </Link>

      <div className="mt-auto flex flex-wrap gap-2">
        {debt.es_tarjeta && <RegisterPurchaseButton debtId={debt.id} loans={loans} />}
        <RegisterRecordButton
          label={debtMessages.paymentForm.title}
          disabled={debt.saldo_pendiente <= 0}
          config={{
            // La cuota pactada, sin pasarse de lo que falta.
            defaults: {
              monto:
                debt.cuota_pactada !== null && !debt.es_tarjeta
                  ? Math.min(debt.cuota_pactada, debt.saldo_pendiente)
                  : undefined,
            },
            submitLabel: () => debtMessages.paymentForm.title,
            onSubmit: async (fd) => {
              const r = await registerDebtPayment(debt.id, fd);
              const id = r.paymentId;
              return { ...r, undo: id ? () => undoDebtPayment(id, debt.id) : undefined };
            },
          }}
        />
      </div>
    </li>
  );
}
