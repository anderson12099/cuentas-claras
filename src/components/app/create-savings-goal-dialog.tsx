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
import { savingsMessages } from "@/config/messages";
import { savingsGoalFormSchema, type SavingsGoalFormValues } from "@/lib/validations/savings";
import { createSavingsGoal, updateSavingsGoal } from "@/app/(app)/ahorros/actions";

/**
 * Crear una meta de ahorro o editarla (`goal`). Mismo patrón que CreateDebtDialog: Dialog controlado + zod +
 * react-hook-form.
 */
export function SavingsGoalDialog({
  goal,
}: {
  goal?: { id: string; nombre: string; monto_objetivo: number; fecha_objetivo: string | null };
}) {
  const initial: SavingsGoalFormValues = {
    nombre: goal?.nombre ?? "",
    montoObjetivo: montoToInput(goal?.monto_objetivo),
    fechaObjetivo: goal?.fecha_objetivo ?? "",
  };
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | undefined>();

  const form = useForm<SavingsGoalFormValues>({
    resolver: zodResolver(savingsGoalFormSchema),
    defaultValues: initial,
  });

  const errors = form.formState.errors;

  function resetAndClose() {
    form.reset(initial);
    setFormError(undefined);
    setOpen(false);
  }

  function onSubmit(values: SavingsGoalFormValues) {
    setFormError(undefined);
    const formData = new FormData();
    formData.set("nombre", values.nombre);
    formData.set("montoObjetivo", values.montoObjetivo);
    formData.set("fechaObjetivo", values.fechaObjetivo ?? "");

    startTransition(async () => {
      const result = goal
        ? await updateSavingsGoal(goal.id, formData)
        : await createSavingsGoal(formData);
      if (!result.success) {
        setFormError(result.error ?? "No se pudo guardar la meta.");
        return;
      }
      resetAndClose();
      if (goal) router.refresh();
      else router.push(`/ahorros?meta=${result.goalId}`);
    });
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={goal ? "ghost" : "default"}
        className="max-md:h-11"
        onClick={() => {
          form.reset(initial);
          setOpen(true);
        }}
      >
        {!goal && <Plus className="size-4" aria-hidden="true" />}
        {goal ? savingsMessages.edit : savingsMessages.newGoal}
      </Button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : resetAndClose())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{goal ? savingsMessages.editTitle : savingsMessages.formTitle}</DialogTitle>
          </DialogHeader>

          <form className="min-w-0 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FormField
              id="nombre"
              label={savingsMessages.fields.nombre.label}
              error={errors.nombre?.message}
            >
              <input
                id="nombre"
                autoFocus
                placeholder={savingsMessages.fields.nombre.placeholder}
                aria-invalid={!!errors.nombre}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none md:h-9 md:text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("nombre")}
              />
            </FormField>

            <FormField
              id="montoObjetivo"
              label={savingsMessages.fields.montoObjetivo.label}
              error={errors.montoObjetivo?.message}
            >
              <NumberInput
                id="montoObjetivo"
                placeholder={savingsMessages.fields.montoObjetivo.placeholder}
                aria-invalid={!!errors.montoObjetivo}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-3 text-xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("montoObjetivo")}
              />
            </FormField>

            <FormField id="fechaObjetivo" label={savingsMessages.fields.fechaObjetivo.label}>
              <input
                id="fechaObjetivo"
                type="date"
                className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none md:h-9 md:text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                {...form.register("fechaObjetivo")}
              />
            </FormField>

            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}

            <Button type="submit" className="w-full" loading={isPending}>
              {isPending ? savingsMessages.submitLoading : savingsMessages.submit}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
