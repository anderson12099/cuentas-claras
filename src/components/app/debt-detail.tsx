"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecordList, type RecordRow } from "@/components/app/record-list";
import { EditRecordDialog, RegisterRecordButton } from "@/components/app/record-form";
import { formatCurrency, formatDate } from "@/lib/format";
import { cardMessages, debtMessages, recordMessages, voidMessages } from "@/config/messages";
import {
  registerDebtPayment,
  updateDebtPayment,
  undoDebtPayment,
  updateCardPurchase,
  undoCardPurchase,
  markDebtPaid,
  annulDebt,
} from "@/app/(app)/deudas/actions";
import {
  RegisterPurchaseButton,
  usePurchaseFields,
  type LinkableLoan,
} from "@/components/app/card-purchase";
import { CatalogContext } from "@/components/app/transaction-list";
import { VoidEntityButton } from "@/components/app/void-entity";
import { EditDebtDialog } from "@/components/app/edit-debt-dialog";
import { EditHistoryList } from "@/components/app/edit-history-list";
import type { EditLogRow } from "@/lib/audit-log";
import { cn } from "@/lib/utils";

export interface DebtPaymentRow {
  id: string;
  monto: number;
  fecha: string;
  estado: "activo" | "anulado";
  created_at: string;
}

export interface CardPurchaseRow extends DebtPaymentRow {
  descripcion: string | null;
  cuotas: number;
  category_id: string | null;
  categoria: string | null;
  /** Compra hecha para otra persona: quién la debe y cuánto le falta. */
  prestamo: { persona: string; saldo: number } | null;
}

export interface DebtDetail {
  id: string;
  acreedor: string;
  descripcion: string | null;
  monto_inicial: number;
  saldo_pendiente: number;
  estado: "activa" | "pagada";
  fecha_inicio: string;
  fecha_vencimiento: string | null;
  cuota_pactada: number | null;
  frecuencia: string | null;
  es_tarjeta: boolean;
}

export function DebtDetailView({
  debt,
  payments,
  purchases,
  loans,
  edits,
}: {
  debt: DebtDetail;
  payments: DebtPaymentRow[];
  purchases: CardPurchaseRow[];
  /** Préstamos ya registrados que se pueden enlazar a una compra. */
  loans: LinkableLoan[];
  edits: EditLogRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  function handleMarkPaid() {
    if (!window.confirm(debtMessages.detail.markPaidConfirm)) return;
    startTransition(async () => {
      const result = await markDebtPaid(debt.id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  const purchaseFields = usePurchaseFields();
  const { categories } = React.use(CatalogContext);
  // En una tarjeta el signo es el de la deuda: la compra resta, el pago suma.
  const rows: RecordRow[] = [
    ...payments.map((p) => ({
      id: p.id,
      titulo: debt.es_tarjeta ? cardMessages.pago : debtMessages.abono,
      contexto: debt.es_tarjeta ? null : debt.acreedor,
      fecha: p.fecha,
      monto: p.monto,
      direccion: debt.es_tarjeta ? ("entra" as const) : ("sale" as const),
      anulado: p.estado === "anulado",
      orden: p.fecha + p.created_at,
    })),
    ...purchases.map((c) => ({
      id: c.id,
      titulo: c.descripcion || cardMessages.compra,
      contexto: [
        c.prestamo
          ? c.prestamo.saldo > 0
            ? cardMessages.teDebe(c.prestamo.persona, formatCurrency(c.prestamo.saldo))
            : cardMessages.tePago(c.prestamo.persona)
          : c.categoria,
        c.cuotas > 1 ? cardMessages.meses(c.cuotas) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      fecha: c.fecha,
      monto: c.monto,
      direccion: "sale" as const,
      anulado: c.estado === "anulado",
      orden: c.fecha + c.created_at,
    })),
  ].sort((a, b) => b.orden.localeCompare(a.orden));
  const selectedRow = rows.find((r) => r.id === selectedId) ?? null;
  const selected = payments.find((p) => p.id === selectedId);
  const selectedPurchase = purchases.find((c) => c.id === selectedId);

  return (
    <div className="space-y-6">
      <Link
        href="/deudas"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {debtMessages.detail.back}
      </Link>

      {/* Escritorio (lg): resumen + registrar a la izquierda, historial a la derecha. */}
      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-6">
      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-xl font-semibold text-foreground">
            {debt.acreedor}
          </h1>
          <div className="flex shrink-0 items-center gap-1">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                debt.estado === "pagada"
                  ? "bg-success/10 text-success"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {debt.estado === "pagada"
                ? debtMessages.detail.paidBadge
                : debtMessages.detail.activeBadge}
            </span>
            <EditDebtDialog debt={debt} />
          </div>
        </div>

        {debt.descripcion && (
          <p className="mt-1 text-sm break-words text-muted-foreground">{debt.descripcion}</p>
        )}

        <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {formatCurrency(Math.max(0, debt.saldo_pendiente))}
        </p>
        <p className="text-xs text-muted-foreground">
          {debt.es_tarjeta ? cardMessages.debes : debtMessages.detail.saldoPendiente}
        </p>
        {debt.saldo_pendiente < 0 && (
          <p className="mt-1 text-xs text-warning-text">
            {debtMessages.overpaid(formatCurrency(-debt.saldo_pendiente))}
          </p>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">
              {debt.es_tarjeta ? cardMessages.saldoAnterior : debtMessages.detail.montoInicial}
            </dt>
            <dd className="font-medium text-foreground">{formatCurrency(debt.monto_inicial)}</dd>
          </div>
          {debt.cuota_pactada != null && !debt.es_tarjeta && (
            <div>
              <dt className="text-xs text-muted-foreground">
                {debtMessages.detail.cuotaPactada}
              </dt>
              <dd className="font-medium text-foreground">
                {formatCurrency(debt.cuota_pactada)}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted-foreground">{debtMessages.detail.fechaInicio}</dt>
            <dd className="font-medium text-foreground">{formatDate(debt.fecha_inicio)}</dd>
          </div>
          {debt.fecha_vencimiento && (
            <div>
              <dt className="text-xs text-muted-foreground">
                {debtMessages.detail.fechaVencimiento}
              </dt>
              <dd className="font-medium text-foreground">
                {formatDate(debt.fecha_vencimiento)}
              </dd>
            </div>
          )}
          {debt.frecuencia && !debt.es_tarjeta && (
            <div>
              <dt className="text-xs text-muted-foreground">{debtMessages.detail.frecuencia}</dt>
              <dd className="font-medium text-foreground capitalize">{debt.frecuencia}</dd>
            </div>
          )}
        </dl>

        {debt.es_tarjeta && (
          <p className="mt-4 text-xs text-muted-foreground">{cardMessages.nota}</p>
        )}

        {debt.estado === "activa" && (
          <Button
            type="button"
            variant="outline"
            className="mt-4 h-11 w-full"
            loading={isPending}
            onClick={handleMarkPaid}
          >
            {debtMessages.detail.markPaid}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
      {debt.es_tarjeta && <RegisterPurchaseButton debtId={debt.id} loans={loans} />}
      {debt.estado === "activa" && (
        <RegisterRecordButton
          disabled={debt.es_tarjeta && debt.saldo_pendiente <= 0}
          label={debtMessages.paymentForm.title}
          config={{
            submitLabel: () => debtMessages.paymentForm.title,
            onSubmit: async (fd) => {
              const r = await registerDebtPayment(debt.id, fd);
              const id = r.paymentId;
              return { ...r, undo: id ? () => undoDebtPayment(id, debt.id) : undefined };
            },
          }}
        />
      )}
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <VoidEntityButton
        label={voidMessages.debt}
        backHref="/deudas"
        action={() => annulDebt(debt.id)}
      />
        </div>
        <div className="min-w-0 space-y-6">
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">
          {debt.es_tarjeta ? cardMessages.history : debtMessages.detail.history}
        </h2>
        <RecordList
          items={rows}
          empty={debt.es_tarjeta ? cardMessages.historyEmpty : debtMessages.detail.historyEmpty}
          onSelect={(row) => setSelectedId(row.id)}
        />
      </div>

      <EditRecordDialog
        row={selectedRow}
        onClose={() => setSelectedId(null)}
        entidadTipo={selectedPurchase ? "debt_purchase" : "debt_payment"}
        config={
          selectedPurchase
            ? {
                ...purchaseFields({
                  ajena: selectedPurchase.prestamo !== null,
                  cuotas: selectedPurchase.cuotas,
                }),
                defaults: {
                  monto: selectedPurchase.monto,
                  fecha: selectedPurchase.fecha,
                  descripcion: selectedPurchase.descripcion ?? "",
                  chips: {
                    categoryId: selectedPurchase.category_id ?? "",
                    cuotas: String(selectedPurchase.cuotas),
                  },
                },
                submitLabel: () => recordMessages.saveChanges,
                onSubmit: (fd) => updateCardPurchase(selectedPurchase.id, debt.id, fd),
              }
            : selected && {
            defaults: { monto: selected.monto, fecha: selected.fecha },
            submitLabel: () => recordMessages.saveChanges,
            onSubmit: (fd) => updateDebtPayment(selected.id, debt.id, fd),
          }
        }
        onAnular={
          selectedPurchase
            ? () => undoCardPurchase(selectedPurchase.id, debt.id)
            : selected && (() => undoDebtPayment(selected.id, debt.id))
        }
        formatHistoryValue={(campo, valor) =>
          campo === "category_id" && valor
            ? (categories.find((c) => c.id === valor)?.nombre ?? valor)
            : valor
        }
      />

      <EditHistoryList
        edits={edits}
        fieldLabels={debtMessages.editHistory.fieldLabels}
        title={debtMessages.editHistory.title}
        empty={debtMessages.editHistory.empty}
      />
        </div>
      </div>
    </div>
  );
}
