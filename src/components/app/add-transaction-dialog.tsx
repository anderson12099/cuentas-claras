"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { ChipSelect } from "@/components/app/chip-select";
import { transactionMessages } from "@/config/messages";
import {
  transactionFormSchema,
  type TransactionFormValues,
  type TransactionType,
} from "@/lib/validations/transaction";
import { todayISO } from "@/lib/format";
import { createTransaction } from "@/app/(app)/movimientos/transaction-actions";

type FormValues = TransactionFormValues;

interface AccountOption {
  id: string;
  nombre: string;
}

interface CategoryOption {
  id: string;
  nombre: string;
  tipo_movimiento: "gasto" | "ingreso" | "ambos";
}

interface AddTransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountOption[];
  categories: CategoryOption[];
  onSaved: (result: { monto: number; tipo: TransactionType; transactionId: string }) => void;
}

export function AddTransactionDialog({
  open,
  onOpenChange,
  accounts,
  categories,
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

  const tipo = form.watch("tipo");
  const errors = form.formState.errors;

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
      const result = await createTransaction(formData);
      if (!result.success || !result.transactionId) {
        setFormError(result.error ?? "No se pudo guardar el movimiento.");
        return;
      }
      onSaved({
        monto: result.monto ?? 0,
        tipo: values.tipo,
        transactionId: result.transactionId,
      });
      resetAndClose();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : resetAndClose())}>
      <DialogContent className="sm:max-w-md">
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
                aria-label={transactionMessages.fields.monto.label}
                value={field.value}
                onChange={(v) => field.onChange(v as TransactionType)}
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
            <input
              id="monto"
              inputMode="decimal"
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
                  options={accounts.map((a) => ({ value: a.id, label: a.nombre }))}
                />
              )}
            />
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
              className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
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

          <Button type="submit" className="w-full" loading={isPending}>
            {isPending ? transactionMessages.submitLoading : transactionMessages.submit}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
