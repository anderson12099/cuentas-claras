"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { NumberInput } from "@/components/forms/number-input";
import { FormField } from "@/components/forms/form-field";
import { ChipSelect } from "@/components/app/chip-select";
import { cardMessages, duplicateMessages, transactionMessages } from "@/config/messages";
import {
  transactionFormSchema,
  type TransactionFormValues,
  type TransactionType,
} from "@/lib/validations/transaction";
import { todayISO } from "@/lib/format";
import { parseMonto } from "@/lib/validations/monto";
import type { ActionOutcome } from "@/components/app/record-form";
import { createTransaction, undoTransaction } from "@/app/(app)/movimientos/transaction-actions";
import { registerCardPurchase, undoCardPurchase } from "@/app/(app)/deudas/actions";

type FormValues = TransactionFormValues;

interface AccountOption {
  id: string;
  nombre: string;
}

interface CategoryOption {
  id: string;
  nombre: string;
  tipo_movimiento: "gasto" | "ingreso" | "ambos";
  sistema?: boolean;
}

interface AddTransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountOption[];
  categories: CategoryOption[];
  /** Tarjetas de crédito: se ofrecen junto a las cuentas al registrar un gasto. */
  cards: AccountOption[];
  onSaved: (result: { monto: number; undo: () => Promise<ActionOutcome> }) => void;
}

export function AddTransactionDialog({
  open,
  onOpenChange,
  accounts,
  categories,
  cards,
  onSaved,
}: AddTransactionDialogProps) {
  const [isPending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | undefined>();

  const form = useForm<FormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      tipo: "gasto",
      monto: "",
      accountId: accounts[0]?.id ?? "",
      categoryId: "",
      fecha: todayISO(),
      descripcion: "",
    },
  });

  const tipo = useWatch({ control: form.control, name: "tipo" });
  const categoryId = useWatch({ control: form.control, name: "categoryId" });
  const accountId = useWatch({ control: form.control, name: "accountId" });
  const conTarjeta = cards.some((c) => c.id === accountId);
  const errors = form.formState.errors;
  const avisoDuplicado =
    tipo === "gasto" && categories.some((c) => c.id === categoryId && c.sistema);

  const categoryOptions = [
    { value: "", label: "Sin categoría" },
    ...categories
      .filter((c) => c.tipo_movimiento === tipo || c.tipo_movimiento === "ambos")
      .map((c) => ({ value: c.id, label: c.nombre })),
  ];

  function resetAndClose() {
    form.reset({
      tipo: "gasto",
      monto: "",
      accountId: accounts[0]?.id ?? "",
      categoryId: "",
      fecha: todayISO(),
      descripcion: "",
    });
    setFormError(undefined);
    onOpenChange(false);
  }

  function onSubmit(values: FormValues) {
    setFormError(undefined);
    const formData = new FormData();
    formData.set("tipo", values.tipo);
    formData.set("monto", values.monto);
    formData.set("accountId", values.accountId);
    formData.set("categoryId", values.categoryId ?? "");
    formData.set("fecha", values.fecha);
    formData.set("descripcion", values.descripcion ?? "");

    startTransition(async () => {
      if (conTarjeta) {
        const r = await registerCardPurchase(values.accountId, formData);
        const id = r.purchaseId;
        if (!r.success || !id) {
          setFormError(r.error ?? "No se pudo guardar la compra.");
          return;
        }
        onSaved({
          monto: parseMonto(values.monto),
          undo: () => undoCardPurchase(id, values.accountId),
        });
        return resetAndClose();
      }
      let result = await createTransaction(formData);
      if (result.needsConfirm) {
        if (!window.confirm(result.needsConfirm)) return;
        formData.set("confirmado", "1");
        result = await createTransaction(formData);
      }
      if (!result.success || !result.transactionId) {
        setFormError(result.error ?? "No se pudo guardar el movimiento.");
        return;
      }
      const id = result.transactionId;
      onSaved({ monto: result.monto ?? 0, undo: () => undoTransaction(id) });
      resetAndClose();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : resetAndClose())}>
      {/* M1: por debajo de sm es un panel anclado abajo (§1.1), con "Guardar"
          fijo al pie para que el teclado numérico no lo saque de la vista. */}
      <DialogContent className="max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[90dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-0 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{transactionMessages.formTitle[tipo]}</DialogTitle>
        </DialogHeader>

        <form
          className="min-w-0 space-y-4"
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
        >
          <Controller
            control={form.control}
            name="tipo"
            render={({ field }) => (
              <ChipSelect
                aria-label={transactionMessages.filters.type}
                value={field.value}
                onChange={(v) => {
                  field.onChange(v as TransactionType);
                  // Un ingreso no entra a una tarjeta.
                  if (v === "ingreso" && conTarjeta) {
                    form.setValue("accountId", accounts[0]?.id ?? "");
                  }
                }}
                options={[
                  { value: "gasto", label: transactionMessages.type.gasto },
                  { value: "ingreso", label: transactionMessages.type.ingreso },
                ]}
              />
            )}
          />

          <FormField
            id="monto"
            label={transactionMessages.fields.monto.label}
            error={errors.monto?.message}
          >
            <NumberInput
              id="monto"
              autoFocus
              placeholder={transactionMessages.fields.monto.placeholder}
              aria-invalid={!!errors.monto}
              className="h-14 w-full rounded-lg border border-input bg-transparent px-3 text-3xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
              {...form.register("monto")}
            />
          </FormField>

          <FormField
            id="accountId"
            label={transactionMessages.fields.cuenta.label}
            error={errors.accountId?.message}
          >
            <Controller
              control={form.control}
              name="accountId"
              render={({ field }) => (
                <ChipSelect
                  aria-label={transactionMessages.fields.cuenta.label}
                  value={field.value}
                  onChange={field.onChange}
                  options={[...accounts, ...(tipo === "gasto" ? cards : [])].map((a) => ({
                    value: a.id,
                    label: a.nombre,
                  }))}
                />
              )}
            />
            {conTarjeta && (
              <p className="text-xs text-muted-foreground">{cardMessages.quickHint}</p>
            )}
          </FormField>

          <FormField id="categoryId" label={transactionMessages.fields.categoria.label}>
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <ChipSelect
                  aria-label={transactionMessages.fields.categoria.label}
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  options={categoryOptions}
                />
              )}
            />
            {avisoDuplicado && (
              <p className="text-xs text-warning-text" role="status">
                {duplicateMessages.systemCategory}
              </p>
            )}
          </FormField>

          <FormField
            id="fecha"
            label={transactionMessages.fields.fecha.label}
            error={errors.fecha?.message}
          >
            <input
              id="fecha"
              type="date"
              aria-invalid={!!errors.fecha}
              className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none md:h-9 md:text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
              {...form.register("fecha")}
            />
          </FormField>

          <FormField id="descripcion" label={transactionMessages.fields.descripcion.label}>
            <Textarea
              id="descripcion"
              placeholder={transactionMessages.fields.descripcion.placeholder}
              rows={2}
              {...form.register("descripcion")}
            />
          </FormField>

          {formError && (
            <p className="text-sm text-destructive" role="alert">
              {formError}
            </p>
          )}

          <div className="sticky bottom-0 -mx-4 bg-popover px-4 pt-2 pb-4 sm:static sm:mx-0 sm:p-0">
            <Button type="submit" className="h-11 w-full text-base" loading={isPending}>
              {isPending ? transactionMessages.submitLoading : transactionMessages.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
