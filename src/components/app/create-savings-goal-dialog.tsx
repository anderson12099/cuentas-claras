"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms/form-field";
import { savingsMessages } from "@/config/messages";
import { savingsGoalFormSchema, type SavingsGoalFormValues } from "@/lib/validations/savings";
import { createSavingsGoal } from "@/app/(app)/ahorros/actions";

/**
 * Crear la meta de ahorro (MVP: una sola meta simple, docs/04-casos-de-uso.md
 * caso 14). Mismo patrón que CreateDebtDialog: Dialog controlado + zod +
 * react-hook-form.
 */
export function CreateSavingsGoalDialog() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [formError, setFormError] = React.useState<string | undefined>();

  const form = useForm<SavingsGoalFormValues>({
    resolver: zodResolver(savingsGoalFormSchema),
    defaultValues: { nombre: "", montoObjetivo: "", fechaObjetivo: "" },
  });

  const errors = form.formState.errors;

  function resetAndClose() {
    form.reset({ nombre: "", montoObjetivo: "", fechaObjetivo: "" });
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
      const result = await createSavingsGoal(formData);
      if (!result.success) {
        setFormError(result.error ?? "No se pudo guardar la meta.");
        return;
      }
      resetAndClose();
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden="true" />
        {savingsMessages.newGoal}
      </Button>

      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : resetAndClose())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{savingsMessages.formTitle}</DialogTitle>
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
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive"
                {...form.register("nombre")}
              />
            </FormField>

            <FormField
              id="montoObjetivo"
              label={savingsMessages.fields.montoObjetivo.label}
              error={errors.montoObjetivo?.message}
            >
              <input
                id="montoObjetivo"
                inputMode="decimal"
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
                className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
