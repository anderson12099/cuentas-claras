"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RecordList, type RecordRow } from "@/components/app/record-list";
import { EditRecordDialog, RegisterRecordButton } from "@/components/app/record-form";
import { VoidEntityButton } from "@/components/app/void-entity";
import { LoanFormDialog } from "@/components/app/loan-form-dialog";
import { EditHistoryList } from "@/components/app/edit-history-list";
import { formatCurrency, formatDate } from "@/lib/format";
import { loanMessages, recordMessages, voidMessages } from "@/config/messages";
import {
  registerLoanPayment,
  updateLoanPayment,
  undoLoanPayment,
  annulLoan,
} from "@/app/(app)/prestamos/actions";
import type { LoanRow } from "@/lib/loans";
import type { EditLogRow } from "@/lib/audit-log";
import { cn } from "@/lib/utils";

export interface LoanPaymentRow {
  id: string;
  tipo: "abono" | "cargo_interes";
  monto: number;
  fecha: string;
  estado: "activo" | "anulado";
}

/** Quien presta ve al deudor; el deudor-titular ve quién le prestó. */
function loanTitle(loan: LoanRow, prestamista: string): string {
  const persona =
    loan.rol === "otorgado"
      ? loanMessages.otorgadoA(loan.persona_entidad)
      : loanMessages.recibidoDe(prestamista);
  return loan.concepto ? `${loan.concepto} · ${persona}` : persona;
}

export function LoanDetailView({
  loan,
  payments,
  edits,
  deudores,
  prestamista,
}: {
  loan: LoanRow;
  payments: LoanPaymentRow[];
  edits: EditLogRow[];
  deudores: { id: string; nombre: string }[];
  /** Nombre del titular que prestó (para el título cuando el activo es el deudor). */
  prestamista: string;
}) {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  // Signo desde el bolsillo del titular activo: un abono entra a quien prestó
  // y sale del deudor; un cargo de interés no mueve plata (solo sube el saldo).
  const rows: RecordRow[] = payments.map((p) => ({
    id: p.id,
    titulo: p.tipo === "abono" ? loanMessages.detail.abono : loanMessages.detail.cargoInteres,
    contexto:
      p.tipo === "abono"
        ? (loan.concepto ?? loan.persona_entidad)
        : loanMessages.detail.cargoInteresContexto,
    fecha: p.fecha,
    monto: p.monto,
    direccion: p.tipo === "cargo_interes" ? "neutro" : loan.rol === "otorgado" ? "entra" : "sale",
    anulado: p.estado === "anulado",
  }));
  const selected = payments.find((p) => p.id === selectedId);
  const selectedRow = rows.find((r) => r.id === selectedId) ?? null;

  const interes =
    loan.tipo_interes === "ninguno" || loan.valor_interes == null
      ? loanMessages.detail.sinInteres
      : loan.tipo_interes === "porcentaje_mensual"
        ? loanMessages.detail.porcentaje(loan.valor_interes)
        : loanMessages.detail.montoFijo(formatCurrency(loan.valor_interes));

  return (
    <div className="space-y-6">
      <Link
        href="/prestamos"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {loanMessages.detail.back}
      </Link>

      {/* Escritorio (lg): resumen + registrar a la izquierda, historial a la derecha. */}
      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-6">
      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-xl font-semibold text-foreground">
            {loanTitle(loan, prestamista)}
          </h1>
          <div className="flex shrink-0 items-center gap-1">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                loan.estado === "pagado"
                  ? "bg-success/10 text-success"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {loan.estado === "pagado"
                ? loanMessages.detail.paidBadge
                : loanMessages.detail.activeBadge}
            </span>
            {loan.rol === "otorgado" && <LoanFormDialog loan={loan} deudores={deudores} />}
          </div>
        </div>

        <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {formatCurrency(loan.saldo_pendiente)}
        </p>
        <p className="text-xs text-muted-foreground">{loanMessages.detail.saldo}</p>

        {loan.cuota_sugerida != null && (
          <p className="mt-2 text-sm text-foreground">
            {loanMessages.detail.cuotaSugerida(
              formatCurrency(loan.cuota_sugerida),
              loan.frecuencia ? (loanMessages.detail.frecuencia[loan.frecuencia] ?? null) : null
            )}
          </p>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Dato label={loanMessages.detail.montoPrestado} value={formatCurrency(loan.monto)} />
          <Dato label={loanMessages.detail.interes} value={interes} />
          <Dato label={loanMessages.detail.fecha} value={formatDate(loan.fecha)} />
          {loan.fecha_vencimiento && (
            <Dato
              label={loanMessages.detail.vencimiento}
              value={formatDate(loan.fecha_vencimiento)}
            />
          )}
        </dl>
        {loan.notas && <p className="mt-3 text-xs text-muted-foreground">{loan.notas}</p>}
      </div>

      {loan.estado === "activo" && (
        <RegisterRecordButton
          label={loanMessages.detail.register}
          config={{
            defaults: { monto: loan.cuota_sugerida ?? undefined },
            submitLabel: () => loanMessages.detail.register,
            onSubmit: async (fd) => {
              const r = await registerLoanPayment(loan.id, fd);
              const id = r.paymentId;
              return { ...r, undo: id ? () => undoLoanPayment(id) : undefined };
            },
          }}
        />
      )}

      {loan.rol === "otorgado" && (
        <VoidEntityButton
          label={voidMessages.loan}
          backHref="/prestamos"
          action={() => annulLoan(loan.id)}
        />
      )}
        </div>
        <div className="min-w-0 space-y-6">
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">
          {loanMessages.detail.history}
        </h2>
        <RecordList
          items={rows}
          empty={loanMessages.detail.historyEmpty}
          onSelect={(row) => setSelectedId(row.id)}
        />
      </div>

      <EditRecordDialog
        row={selectedRow}
        onClose={() => setSelectedId(null)}
        entidadTipo="loan_payment"
        config={
          selected && {
            defaults: { monto: selected.monto, fecha: selected.fecha },
            submitLabel: () => recordMessages.saveChanges,
            onSubmit: (fd) => updateLoanPayment(selected.id, fd),
          }
        }
        onAnular={selected && (() => undoLoanPayment(selected.id))}
      />

      <EditHistoryList
        edits={edits}
        fieldLabels={loanMessages.detail.fieldLabels}
        title={loanMessages.detail.editHistory}
        empty={loanMessages.detail.editHistoryEmpty}
      />
        </div>
      </div>
    </div>
  );
}

function Dato({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-medium text-foreground">{value}</dd>
    </div>
  );
}
