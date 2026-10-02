"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { formatCurrency, formatDate, todayISO } from "@/lib/format";
import { debtMessages } from "@/config/messages";
import {
  debtPaymentFormSchema,
  type DebtPaymentFormValues,
} from "@/lib/validations/debt";
import {
  registerDebtPayment,
  undoDebtPayment,
  markDebtPaid,
} from "@/app/(app)/deudas/actions";
import { EditDebtDialog } from "@/components/app/edit-debt-dialog";
import { EditHistoryList } from "@/components/app/edit-history-list";
import type { EditLogRow } from "@/lib/audit-log";
import { cn } from "@/lib/utils";

export interface DebtPaymentRow {
  id: string;
  monto: number;
  fecha: string;
  estado: "activo" | "anulado";
}

export interface DebtDetail {
  id: string;
  acreedor: string;
  monto_inicial: number;
  saldo_pendiente: number;
  estado: "activa" | "pagada";
  fecha_inicio: string;
  fecha_vencimiento: string | null;
  cuota_pactada: number | null;
  frecuencia: string | null;
}

export function DebtDetailView({
  debt,
  payments,
  edits,
}: {
  debt: DebtDetail;
  payments: DebtPaymentRow[];
  edits: EditLogRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();

  const form = useForm<DebtPaymentFormValues>({
    resolver: zodResolver(debtPaymentFormSchema),
    defaultValues: { monto: "", fecha: todayISO() },
  });
  const errors = form.formState.errors;

  function onSubmit(values: DebtPaymentFormValues) {
    setError(undefined);
    const formData = new FormData();
    formData.set("monto", values.monto);
    formData.set("fecha", values.fecha);

    startTransition(async () => {
      const result = await registerDebtPayment(debt.id, formData);
      if (!result.success) {
        setError(result.error ?? "No se pudo guardar el abono.");
        return;
      }
      form.reset({ monto: "", fecha: todayISO() });
      router.refresh();
    });
  }

  function handleUndo(paymentId: string) {
    startTransition(async () => {
      const result = await undoDebtPayment(paymentId, debt.id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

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

  const activePayments = payments.filter((p) => p.estado === "activo");

  return (
    <div className="space-y-6">
      <Link
        href="/deudas"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {debtMessages.detail.back}
      </Link>

      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-lg font-semibold text-foreground">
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

        <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {formatCurrency(debt.saldo_pendiente)}
        </p>
        <p className="text-xs text-muted-foreground">{debtMessages.detail.saldoPendiente}</p>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">{debtMessages.detail.montoInicial}</dt>
            <dd className="font-medium text-foreground">{formatCurrency(debt.monto_inicial)}</dd>
          </div>
          {debt.cuota_pactada != null && (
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
          {debt.frecuencia && (
            <div>
              <dt className="text-xs text-muted-foreground">{debtMessages.detail.frecuencia}</dt>
              <dd className="font-medium text-foreground capitalize">{debt.frecuencia}</dd>
            </div>
          )}
        </dl>

        {debt.estado === "activa" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4 w-full"
            loading={isPending}
            onClick={handleMarkPaid}
          >
            {debtMessages.detail.markPaid}
          </Button>
        )}
      </div>

      {debt.estado === "activa" && (
        <div className="rounded-xl border border-border p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            {debtMessages.paymentForm.title}
          </h2>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="min-w-0 space-y-3">
            <FormField
              id="monto"
              label={debtMessages.paymentForm.fields.monto.label}
              error={errors.monto?.message}
            >
              <input
                id="monto"
                inputMode="decimal"
                placeholder={debtMessages.paymentForm.fields.monto.placeholder}
                aria-invalid={!!errors.monto}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("monto")}
              />
            </FormField>
            <FormField
              id="fecha"
              label={debtMessages.paymentForm.fields.fecha.label}
              error={errors.fecha?.message}
            >
              <input
                id="fecha"
                type="date"
                aria-invalid={!!errors.fecha}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("fecha")}
              />
            </FormField>
            <Button type="submit" className="w-full" loading={isPending}>
              {isPending ? debtMessages.paymentForm.submitLoading : debtMessages.paymentForm.submit}
            </Button>
          </form>
        </div>
      )}

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">
          {debtMessages.detail.history}
        </h2>
        {activePayments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {debtMessages.detail.historyEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {activePayments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{formatCurrency(p.monto)}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(p.fecha)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleUndo(p.id)}
                  className="shrink-0 text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  {debtMessages.undo}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <EditHistoryList
        edits={edits}
        fieldLabels={debtMessages.editHistory.fieldLabels}
        title={debtMessages.editHistory.title}
        empty={debtMessages.editHistory.empty}
      />
    </div>
  );
}
