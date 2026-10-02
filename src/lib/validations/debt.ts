import { z } from "zod";
import { validationMessages } from "@/config/messages";

export const debtFrequencyValues = ["semanal", "quincenal", "mensual", "unico"] as const;
export type DebtFrequency = (typeof debtFrequencyValues)[number];

const montoString = z.string().min(1, validationMessages.monto.required);
const positiveMonto = (val: string) => Number(val.replace(/[^\d]/g, "")) > 0;
const nonNegativeMonto = (val: string) => Number(val.replace(/[^\d]/g, "")) >= 0;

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

/**
 * Editar una deuda existente: además de los campos del formulario de
 * creación, permite corregir `saldoPendiente` directamente — igual que
 * `saldoFinanciacion` en Moto, es el estado "actual" de la deuda, no un
 * valor que la app pueda derivar con certeza de `montoInicial` (una deuda
 * puede empezar a registrarse en la app cuando ya tiene abonos hechos fuera
 * de ella). Permite corregir una deuda cuyo saldo quedó desincronizado.
 */
export const debtEditFormSchema = z.object({
  ...debtFormSchema.shape,
  saldoPendiente: montoString.refine(nonNegativeMonto, validationMessages.monto.positive),
});
export type DebtEditFormValues = z.infer<typeof debtEditFormSchema>;

export const debtEditSchema = z.object({
  ...debtSchema.shape,
  saldoPendiente: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().nonnegative(validationMessages.monto.positive)),
});
export type DebtEditValues = z.infer<typeof debtEditSchema>;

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
