"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { ChipSelect } from "@/components/app/chip-select";
import { formatCurrency, formatDate, formatMonthLabel, todayISO } from "@/lib/format";
import { motorcycleMessages } from "@/config/messages";
import {
  motorcyclePaymentFormSchema,
  motorcyclePaymentTypeValues,
  motorcycleExpenseFormSchema,
  motorcycleExpenseCategoryValues,
  type MotorcyclePaymentFormValues,
  type MotorcycleExpenseFormValues,
} from "@/lib/validations/motorcycle";
import {
  registerMotorcyclePayment,
  undoMotorcyclePayment,
  registerMotorcycleExpense,
  undoMotorcycleExpense,
} from "@/app/(app)/moto/actions";
import { EditMotorcycleDialog } from "@/components/app/edit-motorcycle-dialog";
import { EditHistoryList } from "@/components/app/edit-history-list";
import type { EditLogRow } from "@/lib/audit-log";
import { cn } from "@/lib/utils";

export interface MotorcyclePaymentRow {
  id: string;
  tipo: "cuota" | "abono_capital";
  monto: number;
  fecha: string;
  saldo_despues: number;
  interes_periodo: number | null;
  capital_periodo: number | null;
  cuotas_restantes_despues: number | null;
  estado: "activo" | "anulado";
}

export interface MotorcycleExpenseRow {
  id: string;
  categoria: (typeof motorcycleExpenseCategoryValues)[number];
  monto: number;
  fecha: string;
  descripcion: string | null;
  estado: "activo" | "anulado";
}

export interface MotorcycleDetail {
  id: string;
  nombre: string;
  valor_inicial: number | null;
  saldo_financiacion: number;
  cuota_pactada: number;
  numero_total_cuotas: number;
  cuotas_restantes: number;
  tasa_interes_mensual: number;
  fecha_inicio: string;
  estado: "activa" | "pagada";
}

export function MotorcycleDetailView({
  moto,
  payments,
  expenses,
  edits,
}: {
  moto: MotorcycleDetail;
  payments: MotorcyclePaymentRow[];
  expenses: MotorcycleExpenseRow[];
  edits: EditLogRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();

  const [isExpensePending, startExpenseTransition] = React.useTransition();
  const [expensePendingId, setExpensePendingId] = React.useState<string | null>(null);
  const [expenseError, setExpenseError] = React.useState<string | undefined>();

  const activePayments = payments.filter((p) => p.estado === "activo");
  const lastActiveId = activePayments[0]?.id;

  const activeExpenses = expenses.filter((e) => e.estado === "activo");
  const totalGastos = activeExpenses.reduce((sum, e) => sum + e.monto, 0);

  // Agrupar gastos por mes (YYYY-MM) — mismo criterio que /movimientos, para
  // responder "por mes, para llevar un control" (pedido de Anderson).
  const expenseGroups: { monthKey: string; items: MotorcycleExpenseRow[]; total: number }[] = [];
  for (const e of activeExpenses) {
    const monthKey = e.fecha.slice(0, 7);
    const last = expenseGroups[expenseGroups.length - 1];
    if (last && last.monthKey === monthKey) {
      last.items.push(e);
      last.total += e.monto;
    } else {
      expenseGroups.push({ monthKey, items: [e], total: e.monto });
    }
  }

  const expenseForm = useForm<MotorcycleExpenseFormValues>({
    resolver: zodResolver(motorcycleExpenseFormSchema),
    defaultValues: { categoria: "soat", monto: "", fecha: todayISO(), descripcion: "" },
  });
  const expenseErrors = expenseForm.formState.errors;

  const form = useForm<MotorcyclePaymentFormValues>({
    resolver: zodResolver(motorcyclePaymentFormSchema),
    defaultValues: { tipo: "cuota", monto: "", fecha: todayISO() },
  });
  const errors = form.formState.errors;

  function onSubmit(values: MotorcyclePaymentFormValues) {
    setError(undefined);
    const formData = new FormData();
    formData.set("tipo", values.tipo);
    formData.set("monto", values.monto);
    formData.set("fecha", values.fecha);

    startTransition(async () => {
      const result = await registerMotorcyclePayment(moto.id, formData);
      if (!result.success) {
        setError(result.error ?? "No se pudo guardar el pago.");
        return;
      }
      form.reset({ tipo: "cuota", monto: "", fecha: todayISO() });
      router.refresh();
    });
  }

  function handleUndo(paymentId: string) {
    setError(undefined);
    startTransition(async () => {
      const result = await undoMotorcyclePayment(paymentId, moto.id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function onSubmitExpense(values: MotorcycleExpenseFormValues) {
    setExpenseError(undefined);
    const formData = new FormData();
    formData.set("categoria", values.categoria);
    formData.set("monto", values.monto);
    formData.set("fecha", values.fecha);
    if (values.descripcion) formData.set("descripcion", values.descripcion);

    startExpenseTransition(async () => {
      const result = await registerMotorcycleExpense(moto.id, formData);
      if (!result.success) {
        setExpenseError(result.error ?? "No se pudo guardar el gasto.");
        return;
      }
      expenseForm.reset({ categoria: "soat", monto: "", fecha: todayISO(), descripcion: "" });
      router.refresh();
    });
  }

  function handleUndoExpense(expenseId: string) {
    if (!window.confirm(motorcycleMessages.expenses.undoConfirm)) return;
    setExpenseError(undefined);
    setExpensePendingId(expenseId);
    startExpenseTransition(async () => {
      const result = await undoMotorcycleExpense(expenseId, moto.id);
      setExpensePendingId(null);
      if (!result.success) {
        setExpenseError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <Link
        href="/moto"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {motorcycleMessages.detail.back}
      </Link>

      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-lg font-semibold text-foreground">{moto.nombre}</h1>
          <div className="flex shrink-0 items-center gap-1">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                moto.estado === "pagada"
                  ? "bg-success/10 text-success"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {moto.estado === "pagada"
                ? motorcycleMessages.detail.paidBadge
                : motorcycleMessages.detail.activeBadge}
            </span>
            <EditMotorcycleDialog moto={moto} />
          </div>
        </div>

        <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {formatCurrency(moto.saldo_financiacion)}
        </p>
        <p className="text-xs text-muted-foreground">
          {motorcycleMessages.detail.saldoFinanciacion}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">
              {motorcycleMessages.detail.cuotasRestantesLabel}
            </dt>
            <dd className="font-medium text-foreground">
              {motorcycleMessages.detail.cuotasRestantes(
                moto.cuotas_restantes,
                moto.numero_total_cuotas
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {motorcycleMessages.detail.cuotaPactada}
            </dt>
            <dd className="font-medium text-foreground">{formatCurrency(moto.cuota_pactada)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {motorcycleMessages.detail.tasaInteresMensual}
            </dt>
            <dd className="font-medium text-foreground">{moto.tasa_interes_mensual}%</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">
              {motorcycleMessages.detail.fechaInicio}
            </dt>
            <dd className="font-medium text-foreground">{formatDate(moto.fecha_inicio)}</dd>
          </div>
        </dl>
      </div>

      {moto.estado === "activa" && (
        <div className="rounded-xl border border-border p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            {motorcycleMessages.paymentForm.title}
          </h2>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="min-w-0 space-y-3">
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <ChipSelect
                  aria-label={motorcycleMessages.paymentForm.title}
                  value={field.value}
                  onChange={field.onChange}
                  options={motorcyclePaymentTypeValues.map((v) => ({
                    value: v,
                    label: motorcycleMessages.paymentForm.tipo[v],
                  }))}
                />
              )}
            />
            <FormField
              id="monto"
              label={motorcycleMessages.paymentForm.fields.monto.label}
              error={errors.monto?.message}
            >
              <input
                id="monto"
                inputMode="decimal"
                placeholder={motorcycleMessages.paymentForm.fields.monto.placeholder}
                aria-invalid={!!errors.monto}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("monto")}
              />
            </FormField>
            <FormField
              id="fecha"
              label={motorcycleMessages.paymentForm.fields.fecha.label}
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
              {isPending
                ? motorcycleMessages.paymentForm.submitLoading
                : motorcycleMessages.paymentForm.submit}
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
          {motorcycleMessages.detail.history}
        </h2>
        {activePayments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {motorcycleMessages.detail.historyEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {activePayments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {motorcycleMessages.paymentType[p.tipo]} · {formatCurrency(p.monto)}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(p.fecha)}
                    {p.tipo === "cuota" && p.interes_periodo != null && (
                      <> · interés {formatCurrency(p.interes_periodo)}</>
                    )}
                    {p.tipo === "abono_capital" && p.cuotas_restantes_despues != null && (
                      <> · quedan {p.cuotas_restantes_despues} cuotas</>
                    )}
                  </p>
                </div>
                {p.id === lastActiveId && (
                  <button
                    type="button"
                    onClick={() => handleUndo(p.id)}
                    className="shrink-0 text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    {motorcycleMessages.undo}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Gastos de mantenimiento — independiente del crédito de arriba
          (0010_motorcycle_expense.sql). */}
      <div className="rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">
          {motorcycleMessages.expenses.title}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {motorcycleMessages.expenses.subtitle}
        </p>

        {activeExpenses.length > 0 && (
          <p className="mt-3 text-xl font-semibold tabular-nums text-foreground">
            {formatCurrency(totalGastos)}
          </p>
        )}

        <form
          onSubmit={expenseForm.handleSubmit(onSubmitExpense)}
          noValidate
          className="mt-4 min-w-0 space-y-3"
        >
          <Controller
            control={expenseForm.control}
            name="categoria"
            render={({ field }) => (
              <ChipSelect
                aria-label={motorcycleMessages.expenses.fields.categoria.label}
                value={field.value}
                onChange={field.onChange}
                options={motorcycleExpenseCategoryValues.map((v) => ({
                  value: v,
                  label: motorcycleMessages.expenses.category[v],
                }))}
              />
            )}
          />
          <FormField
            id="expense-monto"
            label={motorcycleMessages.expenses.fields.monto.label}
            error={expenseErrors.monto?.message}
          >
            <input
              id="expense-monto"
              inputMode="decimal"
              placeholder={motorcycleMessages.expenses.fields.monto.placeholder}
              aria-invalid={!!expenseErrors.monto}
              className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
              {...expenseForm.register("monto")}
            />
          </FormField>
          <FormField
            id="expense-fecha"
            label={motorcycleMessages.expenses.fields.fecha.label}
            error={expenseErrors.fecha?.message}
          >
            <input
              id="expense-fecha"
              type="date"
              aria-invalid={!!expenseErrors.fecha}
              className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
              {...expenseForm.register("fecha")}
            />
          </FormField>
          <FormField
            id="expense-descripcion"
            label={motorcycleMessages.expenses.fields.descripcion.label}
          >
            <input
              id="expense-descripcion"
              placeholder={motorcycleMessages.expenses.fields.descripcion.placeholder}
              className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              {...expenseForm.register("descripcion")}
            />
          </FormField>
          <Button type="submit" className="w-full" loading={isExpensePending}>
            {isExpensePending
              ? motorcycleMessages.expenses.submitLoading
              : motorcycleMessages.expenses.submit}
          </Button>
        </form>

        {expenseError && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {expenseError}
          </p>
        )}

        {expenseGroups.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {motorcycleMessages.expenses.empty}
          </p>
        ) : (
          <div className="mt-4 space-y-5">
            {expenseGroups.map((g) => (
              <div key={g.monthKey}>
                <div className="mb-1 flex items-center justify-between gap-3">
                  <h3 className="text-xs font-semibold text-foreground">
                    {formatMonthLabel(g.monthKey)}
                  </h3>
                  <span className="text-xs font-medium text-muted-foreground">
                    {motorcycleMessages.expenses.totalMonth}: {formatCurrency(g.total)}
                  </span>
                </div>
                <ul className="divide-y divide-border">
                  {g.items.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {motorcycleMessages.expenses.category[e.categoria]}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatDate(e.fecha)}
                          {e.descripcion && <> · {e.descripcion}</>}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          {formatCurrency(e.monto)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUndoExpense(e.id)}
                          disabled={isExpensePending && expensePendingId === e.id}
                          className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-destructive disabled:opacity-50"
                        >
                          {isExpensePending && expensePendingId === e.id
                            ? motorcycleMessages.expenses.undoLoading
                            : motorcycleMessages.expenses.undo}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      <EditHistoryList
        edits={edits}
        fieldLabels={motorcycleMessages.editHistory.fieldLabels}
        title={motorcycleMessages.editHistory.title}
        empty={motorcycleMessages.editHistory.empty}
      />
    </div>
  );
}
