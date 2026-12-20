"use client";

import * as React from "react";
import { montoToInput, parseMonto } from "@/lib/validations/monto";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/forms/number-input";
import { FormField } from "@/components/forms/form-field";
import { ChipSelect, type ChipOption } from "@/components/app/chip-select";
import { EditHistoryList } from "@/components/app/edit-history-list";
import { signedAmount, type RecordRow } from "@/components/app/record-list";
import { recordMessages, validationMessages } from "@/config/messages";
import { formatCurrency, todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { EditLogRow } from "@/lib/audit-log";

export interface ActionOutcome {
  success: boolean;
  error?: string;
}

export interface SubmitOutcome extends ActionOutcome {
  /** "Deshacer" del toast: anula lo recién guardado (nunca borra). */
  undo?: () => Promise<ActionOutcome>;
}

export interface ChipField {
  name: string;
  label: string;
  options: ChipOption[];
}

type ChipValues = Record<string, string>;

export interface RecordFormConfig {
  defaults?: { monto?: number; fecha?: string; descripcion?: string; chips?: ChipValues };
  /** Chips visibles según lo elegido (p. ej. Pago → tipo de pago; Gasto → categoría). */
  chips?: (chips: ChipValues) => ChipField[];
  withDescripcion?: (chips: ChipValues) => boolean;
  help?: (chips: ChipValues) => string | null;
  /** Monto antes que los chips (cuando los chips son opcionales). */
  montoFirst?: boolean;
  /** Texto corto que depende de un chip; se envía con los chips. */
  textField?: (chips: ChipValues) => { name: string; label: string; placeholder: string } | null;
  submitLabel: (chips: ChipValues) => string;
  /** Texto a confirmar antes de guardar (p. ej. vista previa del abono a capital). */
  confirmStep?: (fd: FormData, chips: ChipValues) => Promise<{ text?: string; error?: string }>;
  onSubmit: (fd: FormData, chips: ChipValues) => Promise<SubmitOutcome>;
}

const formSchema = z.object({
  monto: z
    .string()
    .min(1, validationMessages.monto.required)
    .refine((v) => parseMonto(v) > 0, validationMessages.monto.positive),
  fecha: z.string().min(1, validationMessages.fecha.required),
  descripcion: z.string().max(280).optional(),
  chips: z.record(z.string(), z.string()),
});
type FormValues = z.infer<typeof formSchema>;

const inputClass =
  "w-full rounded-lg border border-input bg-transparent px-3 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive";

/**
 * Formulario único de registro (crear y editar, en todos los módulos): monto
 * grande → chips → fecha → descripción opcional → botón de 44px.
 */
function RecordForm({
  config,
  idPrefix,
  onDone,
}: {
  config: RecordFormConfig;
  idPrefix: string;
  onDone: (outcome: SubmitOutcome, monto: number) => void;
}) {
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();
  const [pendingConfirm, setPendingConfirm] = React.useState<{
    fd: FormData;
    chips: ChipValues;
    text: string;
  } | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      monto: montoToInput(config.defaults?.monto),
      fecha: config.defaults?.fecha ?? todayISO(),
      descripcion: config.defaults?.descripcion ?? "",
      chips: config.defaults?.chips ?? {},
    },
  });
  const errors = form.formState.errors;
  const chips = useWatch({ control: form.control, name: "chips" });
  const chipFields = config.chips?.(chips) ?? [];
  const help = config.help?.(chips);
  const textField = config.textField?.(chips);

  const montoField = (
    <FormField
      id={`${idPrefix}-monto`}
      label={recordMessages.fields.monto.label}
      error={errors.monto?.message}
    >
      <NumberInput
        id={`${idPrefix}-monto`}
        placeholder={recordMessages.fields.monto.placeholder}
        aria-invalid={!!errors.monto}
        className={`h-14 text-3xl font-semibold tracking-tight ${inputClass}`}
        {...form.register("monto", { onChange: () => setPendingConfirm(null) })}
      />
    </FormField>
  );

  function save(fd: FormData, chipValues: ChipValues) {
    startTransition(async () => {
      const outcome = await config.onSubmit(fd, chipValues);
      if (!outcome.success) {
        setPendingConfirm(null);
        setError(outcome.error ?? recordMessages.error);
        return;
      }
      onDone(outcome, parseMonto(String(fd.get("monto"))));
    });
  }

  function onSubmit(values: FormValues) {
    setError(undefined);
    const fd = new FormData();
    fd.set("monto", values.monto.trim());
    fd.set("fecha", values.fecha);
    fd.set("descripcion", values.descripcion ?? "");
    for (const [k, v] of Object.entries(values.chips)) fd.set(k, v);

    if (!config.confirmStep) return save(fd, values.chips);
    startTransition(async () => {
      const step = await config.confirmStep!(fd, values.chips);
      if (step.error) return setError(step.error);
      if (step.text) return setPendingConfirm({ fd, chips: values.chips, text: step.text });
      save(fd, values.chips);
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="min-w-0 space-y-4">
      {config.montoFirst && montoField}
      {chipFields.map((f) => (
        <FormField key={f.name} id={`${idPrefix}-${f.name}`} label={f.label}>
          <Controller
            control={form.control}
            name={`chips.${f.name}`}
            render={({ field }) => (
              <ChipSelect
                aria-label={f.label}
                value={field.value ?? ""}
                onChange={(v) => {
                  field.onChange(v);
                  setPendingConfirm(null);
                }}
                options={f.options}
              />
            )}
          />
        </FormField>
      ))}
      {help && <p className="-mt-2 text-xs text-muted-foreground">{help}</p>}

      {textField && (
        <FormField id={`${idPrefix}-${textField.name}`} label={textField.label}>
          <input
            id={`${idPrefix}-${textField.name}`}
            maxLength={80}
            placeholder={textField.placeholder}
            className={`h-11 text-base md:text-sm ${inputClass}`}
            {...form.register(`chips.${textField.name}`)}
          />
        </FormField>
      )}

      {!config.montoFirst && montoField}

      <FormField
        id={`${idPrefix}-fecha`}
        label={recordMessages.fields.fecha.label}
        error={errors.fecha?.message}
      >
        <input
          id={`${idPrefix}-fecha`}
          type="date"
          aria-invalid={!!errors.fecha}
          className={`h-11 text-base md:text-sm ${inputClass}`}
          {...form.register("fecha")}
        />
      </FormField>

      {config.withDescripcion?.(chips) && (
        <FormField id={`${idPrefix}-descripcion`} label={recordMessages.fields.descripcion.label}>
          <input
            id={`${idPrefix}-descripcion`}
            placeholder={recordMessages.fields.descripcion.placeholder}
            className={`h-11 text-base md:text-sm ${inputClass}`}
            {...form.register("descripcion")}
          />
        </FormField>
      )}

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {pendingConfirm ? (
        <div className="space-y-3 rounded-lg border border-primary/40 bg-primary/5 p-3" role="status">
          <p className="text-sm text-foreground">{pendingConfirm.text}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => setPendingConfirm(null)}
            >
              {recordMessages.back}
            </Button>
            <Button
              type="button"
              className="h-11"
              loading={isPending}
              onClick={() => save(pendingConfirm.fd, pendingConfirm.chips)}
            >
              {recordMessages.confirm}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="submit" className="h-11 w-full text-base" loading={isPending}>
          {isPending ? recordMessages.saving : config.submitLabel(chips)}
        </Button>
      )}
    </form>
  );
}

export interface SavedToastData {
  id: number;
  message: string;
  undo?: () => Promise<ActionOutcome>;
}

/** Aviso tras guardar, con "Deshacer" durante 5s (la única acción que se llama así). */
export function SavedToast({
  toast,
  onClose,
}: {
  toast: SavedToastData | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [phase, setPhase] = React.useState<"saved" | "undone" | "error">("saved");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, phase === "saved" ? 5000 : 3000);
    return () => clearTimeout(t);
  }, [toast, phase, onClose]);

  if (!toast) return null;

  async function handleUndo() {
    if (!toast?.undo) return;
    setBusy(true);
    const outcome = await toast.undo();
    setBusy(false);
    setPhase(outcome.success ? "undone" : "error");
    router.refresh();
  }

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-36 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-lg bg-foreground px-4 py-2 text-sm text-background shadow-lg md:right-8 md:bottom-24 md:left-auto"
    >
      <span className="min-w-0 py-2">
        {phase === "saved"
          ? toast.message
          : phase === "undone"
            ? recordMessages.undone
            : recordMessages.error}
      </span>
      {phase === "saved" && toast.undo && (
        <button
          type="button"
          onClick={handleUndo}
          disabled={busy}
          className="min-h-11 shrink-0 px-1 font-medium text-background underline underline-offset-2 hover:no-underline disabled:opacity-50"
        >
          {recordMessages.undo}
        </button>
      )}
    </div>
  );
}

/** Botón primario "Registrar …" (44px) que abre el formulario único en un diálogo. */
export function RegisterRecordButton({
  label,
  config,
  disabled,
}: {
  label: string;
  config: RecordFormConfig;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [formKey, setFormKey] = React.useState(0);
  const [toast, setToast] = React.useState<SavedToastData | null>(null);
  const closeToast = React.useCallback(() => setToast(null), []);

  return (
    <>
      <Button
        type="button"
        className="h-11 w-full text-base sm:w-auto"
        onClick={() => setOpen(true)}
        disabled={disabled}
      >
        <Plus className="size-4" aria-hidden="true" />
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setFormKey((k) => k + 1);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          <RecordForm
            key={formKey}
            config={config}
            idPrefix="new"
            onDone={(outcome, monto) => {
              setOpen(false);
              setFormKey((k) => k + 1);
              setToast({
                id: (toast?.id ?? 0) + 1,
                message: recordMessages.saved(formatCurrency(monto)),
                undo: outcome.undo,
              });
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
      <SavedToast key={toast?.id ?? 0} toast={toast} onClose={closeToast} />
    </>
  );
}

/**
 * Diálogo de un registro: editar (si se permite), anular con confirmación y
 * ver su historial de cambios (audit_log, regla 17).
 */
export function EditRecordDialog({
  row,
  onClose,
  entidadTipo,
  config,
  onAnular,
  disabledReason,
  extra,
  formatHistoryValue,
}: {
  row: RecordRow | null;
  onClose: () => void;
  entidadTipo: string;
  config?: RecordFormConfig;
  onAnular?: () => Promise<ActionOutcome>;
  /** Si viene, no se puede editar ni anular este registro (p. ej. pago de moto no último). */
  disabledReason?: string;
  extra?: React.ReactNode;
  formatHistoryValue?: (campo: string, valor: string | null) => string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();

  function handleAnular() {
    if (!row || !onAnular) return;
    if (!window.confirm(recordMessages.anularConfirm(row.titulo, signedAmount(row)))) return;
    setError(undefined);
    startTransition(async () => {
      const outcome = await onAnular();
      if (!outcome.success) return setError(outcome.error ?? recordMessages.error);
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog
      open={!!row}
      onOpenChange={(next) => {
        if (!next) {
          setError(undefined);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{recordMessages.editTitle}</DialogTitle>
        </DialogHeader>
        {row && (
          <div className="min-w-0 space-y-5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{row.titulo}</p>
              <p className="text-xl font-semibold tabular-nums text-foreground">
                {signedAmount(row)}
              </p>
              {row.contexto && (
                <p className="truncate text-xs text-muted-foreground">{row.contexto}</p>
              )}
            </div>

            {disabledReason ? (
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                {disabledReason}
              </p>
            ) : (
              <>
                {config && (
                  <RecordForm
                    key={row.id}
                    config={config}
                    idPrefix={`edit-${row.id}`}
                    onDone={() => {
                      onClose();
                      router.refresh();
                    }}
                  />
                )}
                {extra}
                {onAnular && (
                  <Button
                    type="button"
                    variant="destructive"
                    className="h-11 w-full"
                    loading={isPending}
                    onClick={handleAnular}
                  >
                    {isPending ? recordMessages.anulando : recordMessages.anular}
                  </Button>
                )}
                {error && (
                  <p className="text-sm text-destructive" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}

            <RecordHistory
              key={row.id}
              entidadTipo={entidadTipo}
              entidadId={row.id}
              formatValue={formatHistoryValue}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Historial de un registro, leído al abrir el diálogo con el cliente del
 * navegador (RLS de audit_log limita a los titulares del login). Mismo
 * filtro que `fetchEditHistory`, que solo existe para el servidor.
 */
function RecordHistory({
  entidadTipo,
  entidadId,
  formatValue,
}: {
  entidadTipo: string;
  entidadId: string;
  formatValue?: (campo: string, valor: string | null) => string | null;
}) {
  const [edits, setEdits] = React.useState<EditLogRow[] | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    createClient()
      .from("audit_log")
      .select("id, campo, valor_anterior, valor_nuevo, changed_at")
      .eq("entidad_tipo", entidadTipo)
      .eq("entidad_id", entidadId)
      .order("changed_at", { ascending: false })
      .then(({ data }) => {
        if (!cancelled) setEdits(data ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [entidadTipo, entidadId]);

  if (!edits) {
    return <p className="text-xs text-muted-foreground">{recordMessages.historyLoading}</p>;
  }
  return (
    <EditHistoryList
      edits={edits}
      fieldLabels={recordMessages.fieldLabels}
      title={recordMessages.history}
      empty={recordMessages.historyEmpty}
      formatValue={formatValue}
    />
  );
}
