"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { ChipSelect } from "@/components/app/chip-select";
import { formatCurrency, formatDate, todayISO } from "@/lib/format";
import { savingsMessages } from "@/config/messages";
import {
  savingsContributionFormSchema,
  savingsContributionTypeValues,
  type SavingsContributionFormValues,
} from "@/lib/validations/savings";
import {
  registerContribution,
  undoContribution,
  archiveSavingsGoal,
} from "@/app/(app)/ahorros/actions";
import { cn } from "@/lib/utils";

export interface SavingsContributionRow {
  id: string;
  tipo: "aporte" | "retiro";
  monto: number;
  fecha: string;
  estado: "activo" | "anulado";
}

export interface SavingsGoalDetail {
  id: string;
  nombre: string;
  monto_objetivo: number;
  total_ahorrado: number;
  fecha_objetivo: string | null;
  estado: "activa" | "cumplida" | "archivada"; // "cumplida" es automático (0009) — nunca lo pone el usuario a mano.
}

/** Meses restantes entre hoy y una fecha objetivo, mínimo 1. */
function monthsUntil(fechaObjetivo: string): number {
  const today = new Date();
  const target = new Date(`${fechaObjetivo}T00:00:00`);
  const months =
    (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth());
  return Math.max(1, months);
}

export function SavingsGoalDetailView({
  goal,
  contributions,
}: {
  goal: SavingsGoalDetail;
  contributions: SavingsContributionRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | undefined>();

  const activeContributions = contributions.filter((c) => c.estado === "activo");

  const progressPct =
    goal.monto_objetivo > 0
      ? Math.min(100, Math.max(0, (goal.total_ahorrado / goal.monto_objetivo) * 100))
      : 0;

  const restante = Math.max(0, goal.monto_objetivo - goal.total_ahorrado);
  const aporteSugerido =
    goal.fecha_objetivo && restante > 0 ? restante / monthsUntil(goal.fecha_objetivo) : null;

  const form = useForm<SavingsContributionFormValues>({
    resolver: zodResolver(savingsContributionFormSchema),
    defaultValues: { tipo: "aporte", monto: "", fecha: todayISO() },
  });
  const errors = form.formState.errors;

  function onSubmit(values: SavingsContributionFormValues) {
    setError(undefined);
    const formData = new FormData();
    formData.set("tipo", values.tipo);
    formData.set("monto", values.monto);
    formData.set("fecha", values.fecha);

    startTransition(async () => {
      const result = await registerContribution(goal.id, formData);
      if (!result.success) {
        setError(result.error ?? "No se pudo guardar el movimiento.");
        return;
      }
      form.reset({ tipo: "aporte", monto: "", fecha: todayISO() });
      router.refresh();
    });
  }

  function handleUndo(contributionId: string) {
    if (!window.confirm(savingsMessages.undoConfirm)) return;
    setError(undefined);
    setPendingId(contributionId);
    startTransition(async () => {
      const result = await undoContribution(contributionId, goal.id);
      setPendingId(null);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleArchive() {
    if (!window.confirm(savingsMessages.detail.archiveConfirm)) return;
    setError(undefined);
    startTransition(async () => {
      const result = await archiveSavingsGoal(goal.id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-lg font-semibold text-foreground">
            {goal.nombre}
          </h1>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
              goal.estado === "cumplida"
                ? "bg-success/10 text-success"
                : "bg-muted text-muted-foreground"
            )}
          >
            {goal.estado === "cumplida"
              ? savingsMessages.detail.doneBadge
              : goal.estado === "archivada"
                ? savingsMessages.detail.archivedBadge
                : savingsMessages.detail.activeBadge}
          </span>
        </div>

        <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {formatCurrency(goal.total_ahorrado)}
        </p>
        <p className="text-xs text-muted-foreground">
          {savingsMessages.detail.progress(
            formatCurrency(goal.total_ahorrado),
            formatCurrency(goal.monto_objetivo)
          )}
        </p>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full",
              goal.estado === "cumplida" ? "bg-success" : "bg-primary"
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {goal.fecha_objetivo && (
          <p className="mt-3 text-xs text-muted-foreground">
            {savingsMessages.detail.fechaObjetivo}: {formatDate(goal.fecha_objetivo)}
          </p>
        )}

        {aporteSugerido !== null && goal.estado === "activa" && (
          <p className="mt-1 text-xs text-muted-foreground">
            {savingsMessages.detail.suggestedContribution(formatCurrency(aporteSugerido))}
          </p>
        )}

        {goal.estado !== "archivada" && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-3"
            onClick={handleArchive}
            loading={isPending}
          >
            {savingsMessages.detail.archive}
          </Button>
        )}
      </div>

      {goal.estado === "activa" && (
        <div className="rounded-xl border border-border p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            {savingsMessages.contributionForm.title}
          </h2>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="min-w-0 space-y-3">
            <Controller
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <ChipSelect
                  aria-label={savingsMessages.contributionForm.title}
                  value={field.value}
                  onChange={field.onChange}
                  options={savingsContributionTypeValues.map((v) => ({
                    value: v,
                    label: savingsMessages.contributionForm.tipo[v],
                  }))}
                />
              )}
            />
            <FormField
              id="monto"
              label={savingsMessages.contributionForm.fields.monto.label}
              error={errors.monto?.message}
            >
              <input
                id="monto"
                inputMode="decimal"
                placeholder={savingsMessages.contributionForm.fields.monto.placeholder}
                aria-invalid={!!errors.monto}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("monto")}
              />
            </FormField>
            <FormField
              id="fecha"
              label={savingsMessages.contributionForm.fields.fecha.label}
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
                ? savingsMessages.contributionForm.submitLoading
                : savingsMessages.contributionForm.submit}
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
          {savingsMessages.detail.history}
        </h2>
        {activeContributions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {savingsMessages.detail.historyEmpty}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {activeContributions.map((c) => {
              const isAporte = c.tipo === "aporte";
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {savingsMessages.contributionType[c.tipo]}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{formatDate(c.fecha)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={cn(
                        "text-sm font-semibold tabular-nums",
                        isAporte ? "text-success" : "text-foreground"
                      )}
                    >
                      {isAporte ? "+" : "-"}
                      {formatCurrency(c.monto)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUndo(c.id)}
                      disabled={isPending && pendingId === c.id}
                      className="text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-destructive disabled:opacity-50"
                    >
                      {isPending && pendingId === c.id
                        ? savingsMessages.undoLoading
                        : savingsMessages.undo}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
