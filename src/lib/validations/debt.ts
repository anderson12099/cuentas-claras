import { z } from "zod";
import { validationMessages } from "@/config/messages";

export const debtFrequencyValues = ["semanal", "quincenal", "mensual", "unico"] as const;
export type DebtFrequency = (typeof debtFrequencyValues)[number];

const montoString = z.string().min(1, validationMessages.monto.required);
const positiveMonto = (val: string) => Number(val.replace(/[^\d]/g, "")) > 0;

const debtBaseShape = {
  acreedor: z.string().trim().min(1, validationMessages.acreedor.required),
  fechaInicio: z.string().min(1, validationMessages.fecha.required),
  fechaVencimiento: z.string().optional().or(z.literal("")),
  frecuencia: z.enum(debtFrequencyValues).optional().or(z.literal("")),
};

/** Formulario (cliente): montos siguen como texto mientras el usuario escribe. */
export const debtFormSchema = z.object({
  ...debtBaseShape,
  montoInicial: montoString.refine(positiveMonto, validationMessages.monto.positive),
  cuotaPactada: z
    .string()
    .optional()
    .refine((val) => !val || positiveMonto(val), validationMessages.monto.positive),
});
export type DebtFormValues = z.infer<typeof debtFormSchema>;

/** Servidor: normaliza montos a `number` antes de tocar la base de datos. */
export const debtSchema = z.object({
  ...debtBaseShape,
  montoInicial: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  cuotaPactada: z
    .string()
    .optional()
    .transform((val) => (val ? Number(val.replace(/[^\d]/g, "")) : undefined))
    .pipe(z.number().positive(validationMessages.monto.positive).optional()),
});
export type DebtValues = z.infer<typeof debtSchema>;

/** Registrar un abono a una deuda existente. */
export const debtPaymentSchema = z.object({
  monto: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
export const debtPaymentFormSchema = z.object({
  monto: montoString.refine(positiveMonto, validationMessages.monto.positive),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
export type DebtPaymentFormValues = z.infer<typeof debtPaymentFormSchema>;
