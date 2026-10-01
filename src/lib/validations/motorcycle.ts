import { z } from "zod";
import { validationMessages } from "@/config/messages";

export const motorcyclePaymentTypeValues = ["cuota", "abono_capital"] as const;
export type MotorcyclePaymentType = (typeof motorcyclePaymentTypeValues)[number];

const montoString = z.string().min(1, validationMessages.monto.required);
const positiveMonto = (val: string) => Number(val.replace(/[^\d]/g, "")) > 0;

const motorcycleBaseShape = {
  nombre: z.string().trim().min(1, validationMessages.nombre.required),
  fechaInicio: z.string().min(1, validationMessages.fecha.required),
  valorInicial: z
    .string()
    .optional()
    .refine((val) => !val || positiveMonto(val), validationMessages.monto.positive),
};

/** Formulario (cliente): montos y número de cuotas siguen como texto. */
export const motorcycleFormSchema = z.object({
  ...motorcycleBaseShape,
  saldoFinanciacion: montoString.refine(positiveMonto, validationMessages.monto.positive),
  cuotaPactada: montoString.refine(positiveMonto, validationMessages.monto.positive),
  numeroTotalCuotas: z
    .string()
    .min(1, validationMessages.numeroCuotas.required)
    .refine((val) => Number(val) > 0, validationMessages.numeroCuotas.positive),
  tasaInteresMensual: z
    .string()
    .min(1, validationMessages.tasa.required)
    .refine((val) => {
      const n = Number(val);
      return !Number.isNaN(n) && n >= 0 && n <= 100;
    }, validationMessages.tasa.range),
});
export type MotorcycleFormValues = z.infer<typeof motorcycleFormSchema>;

/** Servidor: normaliza a `number` antes de tocar la base de datos. */
export const motorcycleSchema = z.object({
  ...motorcycleBaseShape,
  saldoFinanciacion: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  cuotaPactada: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  numeroTotalCuotas: z
    .string()
    .transform((val) => Number(val))
    .pipe(z.number().int().positive(validationMessages.numeroCuotas.positive)),
  tasaInteresMensual: z
    .string()
    .transform((val) => Number(val))
    .pipe(z.number().min(0).max(100, validationMessages.tasa.range)),
  valorInicial: z
    .string()
    .optional()
    .transform((val) => (val ? Number(val.replace(/[^\d]/g, "")) : undefined))
    .pipe(z.number().positive(validationMessages.monto.positive).optional()),
});
export type MotorcycleValues = z.infer<typeof motorcycleSchema>;

/** Registrar una cuota o un abono a capital. */
export const motorcyclePaymentFormSchema = z.object({
  tipo: z.enum(motorcyclePaymentTypeValues),
  monto: montoString.refine(positiveMonto, validationMessages.monto.positive),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
export type MotorcyclePaymentFormValues = z.infer<typeof motorcyclePaymentFormSchema>;

export const motorcyclePaymentSchema = z.object({
  tipo: z.enum(motorcyclePaymentTypeValues),
  monto: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  fecha: z.string().min(1, validationMessages.fecha.required),
});

/**
 * Gasto de mantenimiento de la moto (0010_motorcycle_expense.sql) — SOAT,
 * tecnomecánica, pastillas, correa, seguro, mantenimiento general u otro.
 * Independiente del crédito/financiación (motorcyclePaymentSchema arriba).
 */
export const motorcycleExpenseCategoryValues = [
  "soat",
  "tecnomecanica",
  "pastillas",
  "correa",
  "seguro",
  "mantenimiento",
  "otro",
] as const;
export type MotorcycleExpenseCategory = (typeof motorcycleExpenseCategoryValues)[number];

export const motorcycleExpenseFormSchema = z.object({
  categoria: z.enum(motorcycleExpenseCategoryValues),
  monto: montoString.refine(positiveMonto, validationMessages.monto.positive),
  fecha: z.string().min(1, validationMessages.fecha.required),
  descripcion: z.string().optional(),
});
export type MotorcycleExpenseFormValues = z.infer<typeof motorcycleExpenseFormSchema>;

export const motorcycleExpenseSchema = z.object({
  categoria: z.enum(motorcycleExpenseCategoryValues),
  monto: montoString
    .transform((val) => Number(val.replace(/[^\d]/g, "")))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  fecha: z.string().min(1, validationMessages.fecha.required),
  descripcion: z.string().optional(),
});
