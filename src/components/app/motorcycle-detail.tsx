"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/app/chip-select";
import { RecordList, type RecordRow } from "@/components/app/record-list";
import {
  EditRecordDialog,
  RegisterRecordButton,
  type ChipField,
  type RecordFormConfig,
} from "@/components/app/record-form";
import { VoidEntityButton } from "@/components/app/void-entity";
import { EditMotorcycleDialog } from "@/components/app/create-motorcycle-dialog";
import { EditHistoryList } from "@/components/app/edit-history-list";
import { formatCurrency, formatDate } from "@/lib/format";
import { motorcycleMessages, recordMessages, voidMessages } from "@/config/messages";
import {
  motorcyclePaymentTypeValues,
  motorcycleExpenseCategoryValues,
  type MotorcyclePaymentType,
  type MotorcycleExpenseCategory,
} from "@/lib/validations/motorcycle";
import {
  registerMotorcyclePayment,
  previewMotorcyclePayment,
  editMotorcyclePayment,
  undoMotorcyclePayment,
  reclassifyMotorcyclePayment,
  registerMotorcycleExpense,
  updateMotorcycleExpense,
  undoMotorcycleExpense,
  annulMotorcycle,
} from "@/app/(app)/moto/actions";
import type { EditLogRow } from "@/lib/audit-log";
import { cn } from "@/lib/utils";

export interface MotorcyclePaymentRow {
  id: string;
  tipo: MotorcyclePaymentType;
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
  categoria: MotorcycleExpenseCategory;
  monto: number;
  fecha: string;
  descripcion: string | null;
  estado: "activo" | "anulado";
}

/** Los datos del crédito son null en una moto "solo gastos" (R4). */
export interface MotorcycleDetail {
  id: string;
  nombre: string;
  valor_inicial: number | null;
  saldo_financiacion: number | null;
  cuota_pactada: number | null;
  numero_total_cuotas: number | null;
  cuotas_restantes: number | null;
  tasa_interes_mensual: number | null;
  fecha_inicio: string;
  estado: "activa" | "pagada";
}

const paymentTypeChip: ChipField = {
  name: "tipo",
  label: motorcycleMessages.paymentForm.title,
  options: motorcyclePaymentTypeValues.map((v) => ({
    value: v,
    label: motorcycleMessages.paymentType[v],
  })),
};
const categoryChip: ChipField = {
  name: "categoria",
  label: motorcycleMessages.expenses.fields.categoria.label,
  options: motorcycleExpenseCategoryValues.map((v) => ({
    value: v,
    label: motorcycleMessages.expenses.category[v],
  })),
};

type Selected =
  | { kind: "pago"; data: MotorcyclePaymentRow }
  | { kind: "gasto"; data: MotorcycleExpenseRow };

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
  const conCredito = moto.saldo_financiacion != null;
  const pagoDisponible = conCredito && moto.estado === "activa";
  const lastActivePaymentId = payments.find((p) => p.estado === "activo")?.id;
  const totalGastos = expenses
    .filter((e) => e.estado === "activo")
    .reduce((sum, e) => sum + e.monto, 0);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  // Pagos y gastos en una sola lista (R2.1): "Pago" baja el crédito, "Gasto" no.
  const byId = new Map<string, Selected>();
  const rows: RecordRow[] = [];
  for (const p of payments) {
    byId.set(p.id, { kind: "pago", data: p });
    rows.push({
      id: p.id,
      titulo: motorcycleMessages.paymentType[p.tipo],
      contexto: [
        motorcycleMessages.clase.pago,
        p.interes_periodo != null ? `interés ${formatCurrency(p.interes_periodo)}` : null,
        p.cuotas_restantes_despues != null ? `quedan ${p.cuotas_restantes_despues} cuotas` : null,
      ]
        .filter(Boolean)
        .join(" · "),
      fecha: p.fecha,
      monto: p.monto,
      direccion: "sale",
      anulado: p.estado === "anulado",
    });
  }
  for (const e of expenses) {
    byId.set(e.id, { kind: "gasto", data: e });
    const categoria = motorcycleMessages.expenses.category[e.categoria];
    rows.push({
      id: e.id,
      titulo: e.descripcion || categoria,
      contexto: e.descripcion
        ? `${motorcycleMessages.clase.gasto} · ${categoria}`
        : motorcycleMessages.clase.gasto,
      fecha: e.fecha,
      monto: e.monto,
      direccion: "sale",
      anulado: e.estado === "anulado",
    });
  }
  rows.sort((a, b) => b.fecha.localeCompare(a.fecha));

  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;
  const selectedRow = rows.find((r) => r.id === selectedId) ?? null;
  const closeSelected = () => setSelectedId(null);

  const registerConfig: RecordFormConfig = {
    defaults: {
      chips: { clase: pagoDisponible ? "pago" : "gasto", tipo: "cuota", categoria: "soat" },
    },
    chips: (c) =>
      pagoDisponible
        ? [
            {
              name: "clase",
              label: motorcycleMessages.clase.label,
              options: [
                { value: "pago", label: motorcycleMessages.clase.pago },
                { value: "gasto", label: motorcycleMessages.clase.gasto },
              ],
            },
            c.clase === "pago" ? paymentTypeChip : categoryChip,
          ]
        : [categoryChip],
    help: (c) =>
      c.clase === "pago"
        ? motorcycleMessages.paymentHelp[c.tipo as MotorcyclePaymentType]
        : null,
    withDescripcion: (c) => c.clase !== "pago",
    submitLabel: (c) =>
      c.clase === "pago"
        ? motorcycleMessages.paymentSubmit[c.tipo as MotorcyclePaymentType]
        : motorcycleMessages.registerGasto,
    // R5.1: el efecto del abono a capital lo calcula la base antes de guardar.
    confirmStep: async (fd, c) => {
      if (c.clase !== "pago" || c.tipo !== "abono_capital") return {};
      const result = await previewMotorcyclePayment(moto.id, fd);
      if (!result.success || !result.preview) return { error: result.error };
      const p = result.preview;
      return {
        text: motorcycleMessages.preview(
          formatCurrency(p.saldoDespues),
          p.cuotasRestantesAntes,
          p.cuotasRestantesDespues,
          formatCurrency(p.cuotaPactada)
        ),
      };
    },
    onSubmit: async (fd, c) => {
      if (c.clase === "pago") {
        const r = await registerMotorcyclePayment(moto.id, fd);
        const id = r.paymentId;
        return { ...r, undo: id ? () => undoMotorcyclePayment(id, moto.id) : undefined };
      }
      const r = await registerMotorcycleExpense(moto.id, fd);
      const id = r.expenseId;
      return { ...r, undo: id ? () => undoMotorcycleExpense(id, moto.id) : undefined };
    },
  };

  let editConfig: RecordFormConfig | undefined;
  let onAnular: (() => Promise<{ success: boolean; error?: string }>) | undefined;
  let disabledReason: string | undefined;
  let extra: React.ReactNode = null;

  if (selected?.kind === "pago") {
    const p = selected.data;
    if (p.id !== lastActivePaymentId) {
      disabledReason = motorcycleMessages.lastOnly;
    } else {
      editConfig = {
        defaults: { monto: p.monto, fecha: p.fecha, chips: { tipo: p.tipo } },
        chips: () => [paymentTypeChip],
        help: (c) => motorcycleMessages.paymentHelp[c.tipo as MotorcyclePaymentType],
        submitLabel: () => recordMessages.saveChanges,
        onSubmit: (fd) => editMotorcyclePayment(p.id, moto.id, fd),
      };
      onAnular = () => undoMotorcyclePayment(p.id, moto.id);
      extra = <ReclassifyPayment paymentId={p.id} motoId={moto.id} onDone={closeSelected} />;
    }
  } else if (selected?.kind === "gasto") {
    const e = selected.data;
    editConfig = {
      defaults: {
        monto: e.monto,
        fecha: e.fecha,
        descripcion: e.descripcion ?? "",
        chips: { categoria: e.categoria },
      },
      chips: () => [categoryChip],
      withDescripcion: () => true,
      submitLabel: () => recordMessages.saveChanges,
      onSubmit: (fd) => updateMotorcycleExpense(e.id, moto.id, fd),
    };
    onAnular = () => undoMotorcycleExpense(e.id, moto.id);
  }

  return (
    <div className="space-y-6">
      <Link
        href="/moto"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {motorcycleMessages.detail.back}
      </Link>

      {/* Escritorio (lg): resumen + registrar a la izquierda, historial a la derecha. */}
      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-6">
      <div className="rounded-xl border border-border p-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-xl font-semibold text-foreground">{moto.nombre}</h1>
          <div className="flex shrink-0 items-center gap-1">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                conCredito && moto.estado === "pagada"
                  ? "bg-success/10 text-success"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {!conCredito
                ? motorcycleMessages.soloGastosBadge
                : moto.estado === "pagada"
                  ? motorcycleMessages.detail.paidBadge
                  : motorcycleMessages.detail.activeBadge}
            </span>
            <EditMotorcycleDialog moto={moto} />
          </div>
        </div>

        {conCredito ? (
          <>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              {formatCurrency(moto.saldo_financiacion ?? 0)}
            </p>
            <p className="text-xs text-muted-foreground">
              {motorcycleMessages.detail.saldoFinanciacion}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Dato
                label={motorcycleMessages.detail.cuotasRestantesLabel}
                value={motorcycleMessages.detail.cuotasRestantes(
                  moto.cuotas_restantes ?? 0,
                  moto.numero_total_cuotas ?? 0
                )}
              />
              <Dato
                label={motorcycleMessages.detail.cuotaPactada}
                value={formatCurrency(moto.cuota_pactada ?? 0)}
              />
              <Dato
                label={motorcycleMessages.detail.tasaInteresMensual}
                value={`${moto.tasa_interes_mensual ?? 0}%`}
              />
              <Dato
                label={motorcycleMessages.detail.totalGastos}
                value={formatCurrency(totalGastos)}
              />
            </dl>
          </>
        ) : (
          <>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              {formatCurrency(totalGastos)}
            </p>
            <p className="text-xs text-muted-foreground">{motorcycleMessages.detail.totalGastos}</p>
          </>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          {motorcycleMessages.fields.fechaInicio.label}: {formatDate(moto.fecha_inicio)}
        </p>
      </div>

      <RegisterRecordButton
        label={pagoDisponible ? motorcycleMessages.register : motorcycleMessages.registerGasto}
        config={registerConfig}
      />

      <VoidEntityButton
        label={voidMessages.moto}
        backHref="/moto"
        action={() => annulMotorcycle(moto.id)}
      />
        </div>
        <div className="min-w-0 space-y-6">
      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">
          {motorcycleMessages.detail.history}
        </h2>
        <RecordList
          items={rows}
          empty={motorcycleMessages.detail.historyEmpty}
          onSelect={(row) => setSelectedId(row.id)}
        />
      </div>

      <EditRecordDialog
        row={selectedRow}
        onClose={closeSelected}
        entidadTipo={selected?.kind === "gasto" ? "motorcycle_expense" : "motorcycle_payment"}
        config={editConfig}
        onAnular={onAnular}
        disabledReason={disabledReason}
        extra={extra}
        formatHistoryValue={(campo, valor) =>
          campo === "categoria" && valor
            ? (motorcycleMessages.expenses.category[valor as MotorcycleExpenseCategory] ?? valor)
            : campo === "tipo" && valor
              ? (motorcycleMessages.paymentType[valor as MotorcyclePaymentType] ?? valor)
              : valor
        }
      />

      <EditHistoryList
        edits={edits}
        fieldLabels={motorcycleMessages.editHistory.fieldLabels}
        title={motorcycleMessages.editHistory.title}
        empty={motorcycleMessages.editHistory.empty}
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

/** R6.6: el último pago pasa a ser un Gasto de moto (lo hace la base en una operación). */
function ReclassifyPayment({
  paymentId,
  motoId,
  onDone,
}: {
  paymentId: string;
  motoId: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [categoria, setCategoria] = React.useState<string>("otro");
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();

  function handleClick() {
    if (!window.confirm(motorcycleMessages.reclassify.confirm)) return;
    const fd = new FormData();
    fd.set("categoria", categoria);
    startTransition(async () => {
      const result = await reclassifyMotorcyclePayment(paymentId, motoId, fd);
      if (!result.success) return setError(result.error ?? recordMessages.error);
      onDone();
      router.refresh();
    });
  }

  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-sm font-medium text-foreground">{motorcycleMessages.reclassify.title}</p>
      <ChipSelect
        aria-label={categoryChip.label}
        value={categoria}
        onChange={setCategoria}
        options={categoryChip.options}
      />
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full"
        loading={isPending}
        onClick={handleClick}
      >
        {motorcycleMessages.reclassify.submit}
      </Button>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
