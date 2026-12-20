"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { RecordList, type RecordRow } from "@/components/app/record-list";
import {
  EditRecordDialog,
  RegisterRecordButton,
  type ChipField,
} from "@/components/app/record-form";
import { SavingsGoalDialog } from "@/components/app/create-savings-goal-dialog";
import { EditHistoryList } from "@/components/app/edit-history-list";
import { VoidEntityButton } from "@/components/app/void-entity";
import type { EditLogRow } from "@/lib/audit-log";
import { formatCurrency, formatDate } from "@/lib/format";
import { savingsMessages, recordMessages, voidMessages } from "@/config/messages";
import { savingsContributionTypeValues } from "@/lib/validations/savings";
import {
  registerContribution,
  updateContribution,
  undoContribution,
  archiveSavingsGoal,
  reactivateSavingsGoal,
  annulSavingsGoal,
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

const goalEstadoLabel: Record<string, string> = {
  activa: savingsMessages.detail.activeBadge,
  cumplida: savingsMessages.detail.doneBadge,
  archivada: savingsMessages.detail.archivedBadge,
};

const tipoChip: ChipField = {
  name: "tipo",
  label: savingsMessages.contributionForm.title,
  options: savingsContributionTypeValues.map((v) => ({
    value: v,
    label: savingsMessages.contributionForm.tipo[v],
  })),
};

export function SavingsGoalDetailView({
  goal,
  contributions,
  edits,
}: {
  goal: SavingsGoalDetail;
  contributions: SavingsContributionRow[];
  edits: EditLogRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const progressPct =
    goal.monto_objetivo > 0
      ? Math.min(100, Math.max(0, (goal.total_ahorrado / goal.monto_objetivo) * 100))
      : 0;

  const restante = Math.max(0, goal.monto_objetivo - goal.total_ahorrado);
  const aporteSugerido =
    goal.fecha_objetivo && restante > 0 ? restante / monthsUntil(goal.fecha_objetivo) : null;

  // Signo desde el bolsillo del titular (§6.1.4): el aporte sale del Saldo del
  // período (R2.4); el retiro vuelve al bolsillo (+), aunque no es ingreso (R2.10).
  const rows: RecordRow[] = contributions.map((c) => ({
    id: c.id,
    titulo: savingsMessages.contributionType[c.tipo],
    contexto: goal.nombre,
    fecha: c.fecha,
    monto: c.monto,
    direccion: c.tipo === "aporte" ? "sale" : "entra",
    anulado: c.estado === "anulado",
  }));
  const selected = contributions.find((c) => c.id === selectedId);
  const selectedRow = rows.find((r) => r.id === selectedId) ?? null;

  const inactiva = goal.estado === "archivada";

  function handleToggleArchive() {
    if (!inactiva && !window.confirm(savingsMessages.detail.archiveConfirm)) return;
    setError(undefined);
    startTransition(async () => {
      const result = inactiva
        ? await reactivateSavingsGoal(goal.id)
        : await archiveSavingsGoal(goal.id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Escritorio (lg): resumen + registrar a la izquierda, historial a la derecha. */}
      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-6">
      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-lg font-semibold text-foreground">{goal.nombre}</h2>
          <div className="flex shrink-0 items-center gap-1">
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
          <SavingsGoalDialog goal={goal} />
          </div>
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

        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressPct)}
          aria-label={savingsMessages.detail.saved}
        >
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

        <Button
          type="button"
          variant="outline"
          className="mt-4 h-11 w-full"
          onClick={handleToggleArchive}
          loading={isPending}
        >
          {inactiva ? savingsMessages.detail.reactivate : savingsMessages.detail.archive}
        </Button>
      </div>

      {!inactiva && (
        <RegisterRecordButton
          label={savingsMessages.contributionForm.title}
          config={{
            defaults: { chips: { tipo: "aporte" } },
            chips: () => [tipoChip],
            submitLabel: (c) =>
              savingsMessages.contributionForm.submitByTipo[c.tipo as "aporte" | "retiro"],
            onSubmit: async (fd) => {
              const r = await registerContribution(goal.id, fd);
              const id = r.contributionId;
              return { ...r, undo: id ? () => undoContribution(id, goal.id) : undefined };
            },
          }}
        />
      )}

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <VoidEntityButton
        label={voidMessages.goal}
        backHref="/ahorros"
        action={() => annulSavingsGoal(goal.id)}
      />
        </div>
        <div className="min-w-0 space-y-6">
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">
          {savingsMessages.detail.history}
        </h2>
        <RecordList
          items={rows}
          empty={savingsMessages.detail.historyEmpty}
          onSelect={(row) => setSelectedId(row.id)}
        />
      </div>

      <EditRecordDialog
        row={selectedRow}
        onClose={() => setSelectedId(null)}
        entidadTipo="savings_contribution"
        config={
          selected && {
            defaults: { monto: selected.monto, fecha: selected.fecha, chips: { tipo: selected.tipo } },
            chips: () => [tipoChip],
            submitLabel: () => recordMessages.saveChanges,
            onSubmit: (fd) => updateContribution(selected.id, goal.id, fd),
          }
        }
        onAnular={selected && (() => undoContribution(selected.id, goal.id))}
        formatHistoryValue={(campo, valor) =>
          campo === "tipo" && (valor === "aporte" || valor === "retiro")
            ? savingsMessages.contributionType[valor]
            : valor
        }
      />

      <EditHistoryList
        edits={edits}
        fieldLabels={savingsMessages.detail.fieldLabels}
        title={savingsMessages.detail.editHistory}
        empty={savingsMessages.detail.editHistoryEmpty}
        formatValue={(campo, valor) => {
          if (!valor) return valor;
          if (campo === "monto_objetivo") return formatCurrency(Number(valor));
          if (campo === "fecha_objetivo") return formatDate(valor);
          if (campo === "estado") return goalEstadoLabel[valor] ?? valor;
          return valor;
        }}
      />
        </div>
      </div>
    </div>
  );
}
