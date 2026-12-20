"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/forms/number-input";
import { FormField } from "@/components/forms/form-field";
import { montoToInput } from "@/lib/validations/monto";
import { ChipSelect } from "@/components/app/chip-select";
import { motorcycleMessages } from "@/config/messages";
import {
  CREDIT_FIELDS,
  motorcycleFormSchema,
  type MotorcycleFormValues,
} from "@/lib/validations/motorcycle";
import { todayISO } from "@/lib/format";
import { createMotorcycle, updateMotorcycle } from "@/app/(app)/moto/actions";
import type { MotorcycleDetail } from "@/components/app/motorcycle-detail";

const inputClass =
  "h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive md:text-sm";

function defaultsFor(moto?: MotorcycleDetail): MotorcycleFormValues {
  return {
    nombre: moto?.nombre ?? "",
    valorInicial: montoToInput(moto?.valor_inicial),
    saldoFinanciacion: montoToInput(moto?.saldo_financiacion),
    cuotaPactada: montoToInput(moto?.cuota_pactada),
    numeroTotalCuotas: moto?.numero_total_cuotas != null ? String(moto.numero_total_cuotas) : "",
    tasaInteresMensual:
      moto?.tasa_interes_mensual != null ? String(moto.tasa_interes_mensual) : "",
    fechaInicio: moto?.fecha_inicio ?? todayISO(),
  };
}

/**
 * Crear o editar una moto (R4): con crédito (los 4 datos) o "solo gastos"
 * (ninguno). Al editar, la clase no cambia (agregar/quitar crédito no se
 * construye todavía, R4.4). Saldo y plazo los mantiene la base.
 */
function MotorcycleFormDialog({ moto }: { moto?: MotorcycleDetail }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | undefined>();
  const [conCredito, setConCredito] = React.useState(
    moto ? moto.saldo_financiacion != null : true
  );

  const form = useForm<MotorcycleFormValues>({
    resolver: zodResolver(motorcycleFormSchema),
    defaultValues: defaultsFor(moto),
  });
  const errors = form.formState.errors;

  function resetAndClose() {
    form.reset(defaultsFor(moto));
    setFormError(undefined);
    setOpen(false);
  }

  function onSubmit(values: MotorcycleFormValues) {
    setFormError(undefined);
    const formData = new FormData();
    for (const [k, v] of Object.entries(values)) {
      const isCredit = (CREDIT_FIELDS as readonly string[]).includes(k);
      formData.set(k, isCredit && !conCredito ? "" : (v ?? ""));
    }

    startTransition(async () => {
      const result = moto
        ? await updateMotorcycle(moto.id, formData)
        : await createMotorcycle(formData);
      if (!result.success) {
        setFormError(result.error ?? "No se pudo guardar la moto.");
        return;
      }
      if (moto) setOpen(false);
      else resetAndClose();
      router.refresh();
    });
  }

  const creditFields = [
    ["saldoFinanciacion", "monto"],
    ["cuotaPactada", "monto"],
    ["numeroTotalCuotas", "entero"],
    ["tasaInteresMensual", "decimal"],
  ] as const;

  return (
    <>
      {moto ? (
        <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(true)}>
          {motorcycleMessages.detail.edit}
        </Button>
      ) : (
        <Button type="button" className="h-11" onClick={() => setOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {motorcycleMessages.newMotorcycle}
        </Button>
      )}

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : resetAndClose())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {moto ? motorcycleMessages.editForm.title : motorcycleMessages.formTitle}
            </DialogTitle>
          </DialogHeader>

          <form className="min-w-0 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FormField
              id="moto-nombre"
              label={motorcycleMessages.fields.nombre.label}
              error={errors.nombre?.message}
            >
              <input
                id="moto-nombre"
                placeholder={motorcycleMessages.fields.nombre.placeholder}
                aria-invalid={!!errors.nombre}
                className={inputClass}
                {...form.register("nombre")}
              />
            </FormField>

            {!moto && (
              <FormField id="moto-credito" label={motorcycleMessages.creditMode.label}>
                <ChipSelect
                  aria-label={motorcycleMessages.creditMode.label}
                  value={conCredito ? "credito" : "solo_gastos"}
                  onChange={(v) => {
                    setConCredito(v === "credito");
                    // Sin crédito no se envía ninguno de sus datos (R4.2: todos o ninguno).
                    if (v !== "credito") for (const k of CREDIT_FIELDS) form.setValue(k, "");
                  }}
                  options={[
                    { value: "credito", label: motorcycleMessages.creditMode.credito },
                    { value: "solo_gastos", label: motorcycleMessages.creditMode.soloGastos },
                  ]}
                />
              </FormField>
            )}
            {!conCredito && (
              <p className="-mt-2 text-xs text-muted-foreground">
                {motorcycleMessages.creditMode.soloGastosHelp}
              </p>
            )}

            {conCredito &&
              creditFields.map(([name, kind]) => (
                <FormField
                  key={name}
                  id={`moto-${name}`}
                  label={motorcycleMessages.fields[name].label}
                  error={errors[name]?.message}
                >
                  <NumberInput
                    id={`moto-${name}`}
                    kind={kind}
                    placeholder={motorcycleMessages.fields[name].placeholder}
                    aria-invalid={!!errors[name]}
                    className={inputClass}
                    {...form.register(name)}
                  />
                </FormField>
              ))}

            <FormField
              id="moto-valorInicial"
              label={motorcycleMessages.fields.valorInicial.label}
              error={errors.valorInicial?.message}
            >
              <NumberInput
                id="moto-valorInicial"
                placeholder={motorcycleMessages.fields.valorInicial.placeholder}
                aria-invalid={!!errors.valorInicial}
                className={inputClass}
                {...form.register("valorInicial")}
              />
            </FormField>

            <FormField
              id="moto-fechaInicio"
              label={motorcycleMessages.fields.fechaInicio.label}
              error={errors.fechaInicio?.message}
            >
              <input
                id="moto-fechaInicio"
                type="date"
                aria-invalid={!!errors.fechaInicio}
                className={inputClass}
                {...form.register("fechaInicio")}
              />
            </FormField>

            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}

            <Button type="submit" className="h-11 w-full text-base" loading={isPending}>
              {isPending
                ? motorcycleMessages.submitLoading
                : moto
                  ? motorcycleMessages.editForm.submit
                  : motorcycleMessages.submit}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CreateMotorcycleDialog() {
  return <MotorcycleFormDialog />;
}

export function EditMotorcycleDialog({ moto }: { moto: MotorcycleDetail }) {
  return <MotorcycleFormDialog moto={moto} />;
}
