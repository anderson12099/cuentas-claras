"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { ChipSelect } from "@/components/app/chip-select";
import { debtMessages } from "@/config/messages";
import {
  debtEditFormSchema,
  type DebtEditFormValues,
  debtFrequencyValues,
} from "@/lib/validations/debt";
import { updateDebt } from "@/app/(app)/deudas/actions";
import type { DebtDetail } from "@/components/app/debt-detail";

/**
 * Editar una deuda ya creada — pedido del usuario tras no tener forma de
 * corregir un valor mal digitado sin borrar y volver a crear. Mismo
 * formulario que CreateDebtDialog, pre-llenado, más el campo "Saldo
 * pendiente" (editable de forma directa, igual que "Saldo de financiación"
 * en Moto — ver comentario en `updateDebt`). Llama a `updateDebt`, que deja
 * rastro de cada campo cambiado en `audit_log`.
 */
export function EditDebtDialog({ debt }: { debt: DebtDetail }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | undefined>();

  const defaultValues: DebtEditFormValues = {
    acreedor: debt.acreedor,
    montoInicial: String(debt.monto_inicial),
    saldoPendiente: String(debt.saldo_pendiente),
    fechaInicio: debt.fecha_inicio,
    fechaVencimiento: debt.fecha_vencimiento ?? "",
    cuotaPactada: debt.cuota_pactada != null ? String(debt.cuota_pactada) : "",
    frecuencia: (debt.frecuencia as DebtEditFormValues["frecuencia"]) ?? "",
  };

  const form = useForm<DebtEditFormValues>({
    resolver: zodResolver(debtEditFormSchema),
    defaultValues,
  });
  const errors = form.formState.errors;

  function resetAndClose() {
    form.reset(defaultValues);
    setFormError(undefined);
    setOpen(false);
  }

  function onSubmit(values: DebtEditFormValues) {
    setFormError(undefined);
    const formData = new FormData();
    formData.set("acreedor", values.acreedor);
    formData.set("montoInicial", values.montoInicial);
    formData.set("saldoPendiente", values.saldoPendiente);
    formData.set("fechaInicio", values.fechaInicio);
    formData.set("fechaVencimiento", values.fechaVencimiento ?? "");
    formData.set("cuotaPactada", values.cuotaPactada ?? "");
    formData.set("frecuencia", values.frecuencia ?? "");

    startTransition(async () => {
      const result = await updateDebt(debt.id, formData);
      if (!result.success) {
        setFormError(result.error ?? "No se pudo guardar la deuda.");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {debtMessages.detail.edit}
      </Button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : resetAndClose())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{debtMessages.editForm.title}</DialogTitle>
          </DialogHeader>

          <form className="min-w-0 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FormField
              id="edit-acreedor"
              label={debtMessages.fields.acreedor.label}
              error={errors.acreedor?.message}
            >
              <input
                id="edit-acreedor"
                autoFocus
                placeholder={debtMessages.fields.acreedor.placeholder}
                aria-invalid={!!errors.acreedor}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("acreedor")}
              />
            </FormField>

            <FormField
              id="edit-montoInicial"
              label={debtMessages.fields.montoInicial.label}
              error={errors.montoInicial?.message}
            >
              <input
                id="edit-montoInicial"
                inputMode="decimal"
                placeholder={debtMessages.fields.montoInicial.placeholder}
                aria-invalid={!!errors.montoInicial}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("montoInicial")}
              />
            </FormField>

            <FormField
              id="edit-saldoPendiente"
              label={debtMessages.fields.saldoPendiente.label}
              error={errors.saldoPendiente?.message}
            >
              <input
                id="edit-saldoPendiente"
                inputMode="decimal"
                placeholder={debtMessages.fields.saldoPendiente.placeholder}
                aria-invalid={!!errors.saldoPendiente}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("saldoPendiente")}
              />
            </FormField>

            <FormField
              id="edit-fechaInicio"
              label={debtMessages.fields.fechaInicio.label}
              error={errors.fechaInicio?.message}
            >
              <input
                id="edit-fechaInicio"
                type="date"
                aria-invalid={!!errors.fechaInicio}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("fechaInicio")}
              />
            </FormField>

            <FormField id="edit-fechaVencimiento" label={debtMessages.fields.fechaVencimiento.label}>
              <input
                id="edit-fechaVencimiento"
                type="date"
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                {...form.register("fechaVencimiento")}
              />
            </FormField>

            <FormField
              id="edit-cuotaPactada"
              label={debtMessages.fields.cuotaPactada.label}
              error={errors.cuotaPactada?.message}
            >
              <input
                id="edit-cuotaPactada"
                inputMode="decimal"
                placeholder={debtMessages.fields.cuotaPactada.placeholder}
                aria-invalid={!!errors.cuotaPactada}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("cuotaPactada")}
              />
            </FormField>

            <FormField id="edit-frecuencia" label={debtMessages.fields.frecuencia.label}>
              <Controller
                control={form.control}
                name="frecuencia"
                render={({ field }) => (
                  <ChipSelect
                    aria-label={debtMessages.fields.frecuencia.label}
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={[
                      { value: "", label: "Sin definir" },
                      ...debtFrequencyValues.map((v) => ({
                        value: v,
                        label: debtMessages.frequency[v],
                      })),
                    ]}
                  />
                )}
              />
            </FormField>

            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}

            <Button type="submit" className="w-full" loading={isPending}>
              {isPending ? debtMessages.editForm.submitLoading : debtMessages.editForm.submit}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
