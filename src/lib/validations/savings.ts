import { z } from "zod";
import { validationMessages } from "@/config/messages";

export const savingsContributionTypeValues = ["aporte", "retiro"] as const;
export type SavingsContributionType = (typeof savingsContributionTypeValues)[number];

const montoString = z.string().min(1, validationMessages.monto.required);
const positiveMonto = (val: string) => Number(val.replace(/[^\d]/g, "")) > 0;

const savingsGoalBaseShape = {
  nombre: z.string().trim().min(1, validationMessages.acreedor.required),
  fechaObjetivo: z.string().optional().or(z.literal("")),
};

/** Formulario (cliente): el monto sigue como texto mientras el usuario escribe. */
export const savingsGoalFormSchema = z.object({
  ...savingsGoalBaseShape,
  montoObjetivo: montoString.refine(positiveMonto, validationMessages.monto.positive),
});
export type SavingsGoalFormValues = z.infer<typeof savingsGoalFormSchema>;

/** Servidor: normaliza el monto a `number` antes de tocar la base de datos. */
export const savingsGoalSchema = z.object({
  ...savingsGoalBaseShape,
  montoObjetivo: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
});
export type SavingsGoalValues = z.infer<typeof savingsGoalSchema>;

/** Registrar un aporte o retiro sobre una meta existente. */
export const savingsContributionFormSchema = z.object({
  tipo: z.enum(savingsContributionTypeValues),
  monto: montoString.refine(positiveMonto, validationMessages.monto.positive),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
export type SavingsContributionFormValues = z.infer<typeof savingsContributionFormSchema>;

export const savingsContributionSchema = z.object({
  tipo: z.enum(savingsContributionTypeValues),
  monto: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
