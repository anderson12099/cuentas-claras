"use client";

import { montoToInput, parseMonto } from "@/lib/validations/monto";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/forms/number-input";
import { FormField } from "@/components/forms/form-field";
import { ChipSelect } from "@/components/app/chip-select";
import { loanMessages, debtMessages, validationMessages } from "@/config/messages";
import { loanInterestTypeValues, type LoanInterestType } from "@/lib/validations/loan";
import { debtFrequencyValues } from "@/lib/validations/debt";
import type { LoanRow } from "@/lib/loans";
import { todayISO } from "@/lib/format";
import { createLoan, updateLoan } from "@/app/(app)/prestamos/actions";

const OTRA = "__otra__";
const digits = (v: string) => v.trim(); // el servidor interpreta el monto (parseMonto)

const loanFormSchema = z
  .object({
    deudor: z.string(),
    personaEntidad: z.string().max(80),
    concepto: z.string().max(80),
    monto: z
      .string()
      .min(1, validationMessages.monto.required)
      .refine((v) => parseMonto(v) > 0, validationMessages.monto.positive),
    fecha: z.string().min(1, validationMessages.fecha.required),
    fechaVencimiento: z.string(),
    cuotaSugerida: z.string(),
    frecuencia: z.string(),
    tipoInteres: z.enum(loanInterestTypeValues),
    valorInteres: z.string(),
    notas: z.string().max(280),
  })
  .refine((v) => v.deudor !== OTRA || v.personaEntidad.trim().length > 0, {
    message: loanMessages.form.personaRequired,
    path: ["personaEntidad"],
  });
type LoanFormValues = z.infer<typeof loanFormSchema>;

interface TitularOption {
  id: string;
  nombre: string;
}

function defaultsFor(loan: LoanRow | undefined, deudores: TitularOption[]): LoanFormValues {
  return {
    deudor: loan ? (loan.deudor_titular_id ?? OTRA) : (deudores[0]?.id ?? OTRA),
    personaEntidad: loan && !loan.deudor_titular_id ? loan.persona_entidad : "",
    concepto: loan?.concepto ?? "",
    monto: montoToInput(loan?.monto),
    fecha: loan?.fecha ?? todayISO(),
    fechaVencimiento: loan?.fecha_vencimiento ?? "",
    cuotaSugerida: montoToInput(loan?.cuota_sugerida),
    frecuencia: loan?.frecuencia ?? "",
    tipoInteres: loan?.tipo_interes ?? "ninguno",
    valorInteres:
      loan?.valor_interes == null
        ? ""
        : loan.tipo_interes === "monto_fijo"
          ? montoToInput(loan.valor_interes)
          : String(loan.valor_interes),
    notas: loan?.notas ?? "",
  };
}

const inputClass =
  "h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive md:text-sm";

/**
 * Crear o editar un préstamo que hace el titular activo (R4b). El deudor es
 * otro titular del login o una persona por nombre. El saldo y los intereses
 * los calcula la base (0013); el tipo de interés no se cambia al editar.
 */
export function LoanFormDialog({
  loan,
  deudores,
}: {
  loan?: LoanRow;
  /** Titulares del login que pueden ser deudores (sin el activo). */
  deudores: TitularOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | undefined>();

  const form = useForm<LoanFormValues>({
    resolver: zodResolver(loanFormSchema),
    defaultValues: defaultsFor(loan, deudores),
  });
  const errors = form.formState.errors;
  const deudor = useWatch({ control: form.control, name: "deudor" });
  const tipoInteres = useWatch({ control: form.control, name: "tipoInteres" });

  function resetAndClose() {
    form.reset(defaultsFor(loan, deudores));
    setFormError(undefined);
    setOpen(false);
  }

  function onSubmit(v: LoanFormValues) {
    setFormError(undefined);
    const fd = new FormData();
    fd.set("deudorTitularId", v.deudor === OTRA ? "" : v.deudor);
    fd.set("personaEntidad", v.deudor === OTRA ? v.personaEntidad.trim() : "");
    fd.set("concepto", v.concepto.trim());
    fd.set("monto", digits(v.monto));
    fd.set("fecha", v.fecha);
    fd.set("fechaVencimiento", v.fechaVencimiento);
    fd.set("cuotaSugerida", digits(v.cuotaSugerida));
    fd.set("frecuencia", v.frecuencia);
    fd.set("tipoInteres", v.tipoInteres);
    // % admite decimales ("2,5"); el monto fijo se escribe como cualquier monto.
    fd.set(
      "valorInteres",
      v.tipoInteres === "ninguno"
        ? ""
        : v.tipoInteres === "monto_fijo"
          ? digits(v.valorInteres)
          : v.valorInteres.trim()
    );
    fd.set("notas", v.notas.trim());

    startTransition(async () => {
      const result = loan ? await updateLoan(loan.id, fd) : await createLoan(fd);
      if (!result.success) {
        setFormError(result.error ?? "No se pudo guardar el préstamo.");
        return;
      }
      if (loan) setOpen(false);
      else resetAndClose();
      router.refresh();
    });
  }

  const textField = (
    name: "personaEntidad" | "concepto" | "notas",
    copy: { label: string; placeholder: string }
  ) => (
    <FormField id={`loan-${name}`} label={copy.label} error={errors[name]?.message}>
      <input
        id={`loan-${name}`}
        placeholder={copy.placeholder}
        aria-invalid={!!errors[name]}
        className={inputClass}
        {...form.register(name)}
      />
    </FormField>
  );

  return (
    <>
      {loan ? (
        <Button type="button" variant="ghost" className="h-11" onClick={() => setOpen(true)}>
          {loanMessages.detail.edit}
        </Button>
      ) : (
        <Button type="button" className="h-11" onClick={() => setOpen(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {loanMessages.newLoan}
        </Button>
      )}

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : resetAndClose())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {loan ? loanMessages.form.editTitle : loanMessages.form.createTitle}
            </DialogTitle>
          </DialogHeader>

          <form className="min-w-0 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FormField id="loan-deudor" label={loanMessages.form.deudor}>
              <Controller
                control={form.control}
                name="deudor"
                render={({ field }) => (
                  <ChipSelect
                    aria-label={loanMessages.form.deudor}
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      ...deudores.map((t) => ({ value: t.id, label: t.nombre })),
                      { value: OTRA, label: loanMessages.form.otraPersona },
                    ]}
                  />
                )}
              />
            </FormField>
            {deudor === OTRA && textField("personaEntidad", loanMessages.form.personaEntidad)}
            {textField("concepto", loanMessages.form.concepto)}

            <FormField
              id="loan-monto"
              label={loanMessages.form.monto.label}
              error={errors.monto?.message}
            >
              <NumberInput
                id="loan-monto"
                placeholder={loanMessages.form.monto.placeholder}
                aria-invalid={!!errors.monto}
                className="h-14 w-full rounded-lg border border-input bg-transparent px-3 text-3xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("monto")}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                id="loan-fecha"
                label={loanMessages.form.fecha.label}
                error={errors.fecha?.message}
              >
                <input
                  id="loan-fecha"
                  type="date"
                  aria-invalid={!!errors.fecha}
                  className={inputClass}
                  {...form.register("fecha")}
                />
              </FormField>
              <FormField id="loan-fechaVencimiento" label={loanMessages.form.fechaVencimiento.label}>
                <input
                  id="loan-fechaVencimiento"
                  type="date"
                  className={inputClass}
                  {...form.register("fechaVencimiento")}
                />
              </FormField>
            </div>

            <FormField id="loan-tipoInteres" label={loanMessages.form.tipoInteres}>
              {loan ? (
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {loanMessages.form.interes[loan.tipo_interes]} ·{" "}
                  {loanMessages.form.tipoInteresFijo}
                </p>
              ) : (
                <Controller
                  control={form.control}
                  name="tipoInteres"
                  render={({ field }) => (
                    <ChipSelect
                      aria-label={loanMessages.form.tipoInteres}
                      value={field.value}
                      onChange={(v) => field.onChange(v as LoanInterestType)}
                      options={loanInterestTypeValues.map((v) => ({
                        value: v,
                        label: loanMessages.form.interes[v],
                      }))}
                    />
                  )}
                />
              )}
            </FormField>
            {tipoInteres !== "ninguno" && (
              <FormField
                id="loan-valorInteres"
                label={loanMessages.form.valorInteres[tipoInteres].label}
              >
                <NumberInput
                  id="loan-valorInteres"
                  kind={tipoInteres === "monto_fijo" ? "monto" : "decimal"}
                  placeholder={loanMessages.form.valorInteres[tipoInteres].placeholder}
                  className={inputClass}
                  {...form.register("valorInteres")}
                />
              </FormField>
            )}
            {tipoInteres === "porcentaje_mensual" && (
              <p className="-mt-2 text-xs text-muted-foreground">{loanMessages.form.usuraNote}</p>
            )}

            <FormField id="loan-cuotaSugerida" label={loanMessages.form.cuotaSugerida.label}>
              <NumberInput
                id="loan-cuotaSugerida"
                placeholder={loanMessages.form.cuotaSugerida.placeholder}
                className={inputClass}
                {...form.register("cuotaSugerida")}
              />
            </FormField>
            <FormField id="loan-frecuencia" label={loanMessages.form.frecuencia}>
              <Controller
                control={form.control}
                name="frecuencia"
                render={({ field }) => (
                  <ChipSelect
                    aria-label={loanMessages.form.frecuencia}
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      { value: "", label: loanMessages.form.sinFrecuencia },
                      ...debtFrequencyValues.map((v) => ({
                        value: v,
                        label: debtMessages.frequency[v],
                      })),
                    ]}
                  />
                )}
              />
            </FormField>
            {textField("notas", loanMessages.form.notas)}

            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}

            <Button type="submit" className="h-11 w-full text-base" loading={isPending}>
              {isPending ? loanMessages.form.submitLoading : loanMessages.form.submit}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
