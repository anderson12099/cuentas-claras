"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { motorcycleMessages } from "@/config/messages";
import { motorcycleFormSchema, type MotorcycleFormValues } from "@/lib/validations/motorcycle";
import { updateMotorcycle } from "@/app/(app)/moto/actions";
import type { MotorcycleDetail } from "@/components/app/motorcycle-detail";

/**
 * Editar el crédito de la moto ya creado — mismo pedido que "editar deuda"
 * (`EditDebtDialog`), aplicado a Moto. Pre-llena el mismo formulario de
 * CreateMotorcycleDialog y llama a `updateMotorcycle` (recalcula
 * `cuotas_restantes` en backend si cambia el número de cuotas, y deja
 * rastro en `audit_log`).
 */
export function EditMotorcycleDialog({ moto }: { moto: MotorcycleDetail }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | undefined>();

  const defaultValues: MotorcycleFormValues = {
    nombre: moto.nombre,
    valorInicial: moto.valor_inicial != null ? String(moto.valor_inicial) : "",
    saldoFinanciacion: String(moto.saldo_financiacion),
    cuotaPactada: String(moto.cuota_pactada),
    numeroTotalCuotas: String(moto.numero_total_cuotas),
    tasaInteresMensual: String(moto.tasa_interes_mensual),
    fechaInicio: moto.fecha_inicio,
  };

  const form = useForm<MotorcycleFormValues>({
    resolver: zodResolver(motorcycleFormSchema),
    defaultValues,
  });
  const errors = form.formState.errors;

  function resetAndClose() {
    form.reset(defaultValues);
    setFormError(undefined);
    setOpen(false);
  }

  function onSubmit(values: MotorcycleFormValues) {
    setFormError(undefined);
    const formData = new FormData();
    formData.set("nombre", values.nombre);
    formData.set("valorInicial", values.valorInicial ?? "");
    formData.set("saldoFinanciacion", values.saldoFinanciacion);
    formData.set("cuotaPactada", values.cuotaPactada);
    formData.set("numeroTotalCuotas", values.numeroTotalCuotas);
    formData.set("tasaInteresMensual", values.tasaInteresMensual);
    formData.set("fechaInicio", values.fechaInicio);

    startTransition(async () => {
      const result = await updateMotorcycle(moto.id, formData);
      if (!result.success) {
        setFormError(result.error ?? "No se pudo guardar la moto.");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {motorcycleMessages.detail.edit}
      </Button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : resetAndClose())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{motorcycleMessages.editForm.title}</DialogTitle>
          </DialogHeader>

          <form className="min-w-0 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FormField
              id="edit-moto-nombre"
              label={motorcycleMessages.fields.nombre.label}
              error={errors.nombre?.message}
            >
              <input
                id="edit-moto-nombre"
                autoFocus
                placeholder={motorcycleMessages.fields.nombre.placeholder}
                aria-invalid={!!errors.nombre}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("nombre")}
              />
            </FormField>

            <FormField
              id="edit-moto-saldoFinanciacion"
              label={motorcycleMessages.fields.saldoFinanciacion.label}
              error={errors.saldoFinanciacion?.message}
            >
              <input
                id="edit-moto-saldoFinanciacion"
                inputMode="decimal"
                placeholder={motorcycleMessages.fields.saldoFinanciacion.placeholder}
                aria-invalid={!!errors.saldoFinanciacion}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("saldoFinanciacion")}
              />
            </FormField>

            <FormField
              id="edit-moto-valorInicial"
              label={motorcycleMessages.fields.valorInicial.label}
              error={errors.valorInicial?.message}
            >
              <input
                id="edit-moto-valorInicial"
                inputMode="decimal"
                placeholder={motorcycleMessages.fields.valorInicial.placeholder}
                aria-invalid={!!errors.valorInicial}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("valorInicial")}
              />
            </FormField>

            <FormField
              id="edit-moto-cuotaPactada"
              label={motorcycleMessages.fields.cuotaPactada.label}
              error={errors.cuotaPactada?.message}
            >
              <input
                id="edit-moto-cuotaPactada"
                inputMode="decimal"
                placeholder={motorcycleMessages.fields.cuotaPactada.placeholder}
                aria-invalid={!!errors.cuotaPactada}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("cuotaPactada")}
              />
            </FormField>

            <FormField
              id="edit-moto-numeroTotalCuotas"
              label={motorcycleMessages.fields.numeroTotalCuotas.label}
              error={errors.numeroTotalCuotas?.message}
            >
              <input
                id="edit-moto-numeroTotalCuotas"
                inputMode="numeric"
                placeholder={motorcycleMessages.fields.numeroTotalCuotas.placeholder}
                aria-invalid={!!errors.numeroTotalCuotas}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("numeroTotalCuotas")}
              />
            </FormField>

            <FormField
              id="edit-moto-tasaInteresMensual"
              label={motorcycleMessages.fields.tasaInteresMensual.label}
              error={errors.tasaInteresMensual?.message}
            >
              <input
                id="edit-moto-tasaInteresMensual"
                inputMode="decimal"
                placeholder={motorcycleMessages.fields.tasaInteresMensual.placeholder}
                aria-invalid={!!errors.tasaInteresMensual}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("tasaInteresMensual")}
              />
            </FormField>

            <FormField
              id="edit-moto-fechaInicio"
              label={motorcycleMessages.fields.fechaInicio.label}
              error={errors.fechaInicio?.message}
            >
              <input
                id="edit-moto-fechaInicio"
                type="date"
                aria-invalid={!!errors.fechaInicio}
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("fechaInicio")}
              />
            </FormField>

            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}

            <Button type="submit" className="w-full" loading={isPending}>
              {isPending
                ? motorcycleMessages.editForm.submitLoading
                : motorcycleMessages.editForm.submit}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
