import { z } from "zod";
import { parseMonto } from "@/lib/validations/monto";
import { validationMessages } from "@/config/messages";

/**
 * `abono_parcial`: abono quincenal a la cuota del mes (R5.5, opción A) — el
 * interés del mes se cobra una sola vez y la cuota cuenta como pagada al
 * acumular la cuota pactada (0012_moto_credito.sql).
 */
export const motorcyclePaymentTypeValues = ["cuota", "abono_capital", "abono_parcial"] as const;
export type MotorcyclePaymentType = (typeof motorcyclePaymentTypeValues)[number];

const montoString = z.string().min(1, validationMessages.monto.required);
const positiveMonto = (val: string) => parseMonto(val) > 0;
const toMonto = (val: string) => parseMonto(val);

/**
 * R4.2: una moto tiene crédito (los 4 datos) o es "solo gastos" (ninguno).
 * Mismo criterio que el check `motorcycle_credito_completo` de la base.
 */
export const CREDIT_FIELDS = [
  "saldoFinanciacion",
  "cuotaPactada",
  "numeroTotalCuotas",
  "tasaInteresMensual",
] as const;
export const creditoIncompletoMessage =
  "Completa todos los datos del crédito (saldo, cuota, número de cuotas y tasa) o déjalos todos vacíos para una moto solo de gastos.";

function creditoTodoONada(values: Record<string, unknown>) {
  const presentes = CREDIT_FIELDS.filter((k) => {
    const v = values[k];
    return v !== undefined && v !== null && v !== "";
  }).length;
  return presentes === 0 || presentes === CREDIT_FIELDS.length;
}

const motorcycleBaseShape = {
  nombre: z.string().trim().min(1, validationMessages.nombre.required),
  fechaInicio: z.string().min(1, validationMessages.fecha.required),
  valorInicial: z
    .string()
    .optional()
    .refine((val) => !val || positiveMonto(val), validationMessages.monto.positive),
};

/** Formulario (cliente): montos y número de cuotas siguen como texto. */
export const motorcycleFormSchema = z
  .object({
    ...motorcycleBaseShape,
    // 0 es válido: una moto ya pagada se puede seguir editando.
    saldoFinanciacion: z
      .string()
      .optional()
      .refine((val) => !val || toMonto(val) >= 0, validationMessages.monto.positive),
    cuotaPactada: z
      .string()
      .optional()
      .refine((val) => !val || positiveMonto(val), validationMessages.monto.positive),
    numeroTotalCuotas: z
      .string()
      .optional()
      .refine((val) => !val || Number(val) > 0, validationMessages.numeroCuotas.positive),
    tasaInteresMensual: z
      .string()
      .optional()
      .refine((val) => {
        if (!val) return true;
        const n = parseMonto(val);
        return !Number.isNaN(n) && n >= 0 && n <= 100;
      }, validationMessages.tasa.range),
  })
  .refine(creditoTodoONada, { message: creditoIncompletoMessage, path: ["saldoFinanciacion"] });
export type MotorcycleFormValues = z.infer<typeof motorcycleFormSchema>;

const optionalMonto = z
  .string()
  .optional()
  .transform((val) => (val ? toMonto(val) : undefined))
  .pipe(z.number().positive(validationMessages.monto.positive).optional());

/**
 * Servidor: normaliza a `number` antes de tocar la base de datos. Los datos
 * del crédito son opcionales en bloque (moto "solo gastos", R4).
 */
export const motorcycleSchema = z
  .object({
    ...motorcycleBaseShape,
    saldoFinanciacion: z
      .string()
      .optional()
      .transform((val) => (val ? toMonto(val) : undefined))
      .pipe(z.number().nonnegative(validationMessages.monto.positive).optional()),
    cuotaPactada: optionalMonto,
    numeroTotalCuotas: z
      .string()
      .optional()
      .transform((val) => (val ? Number(val) : undefined))
      .pipe(z.number().int().positive(validationMessages.numeroCuotas.positive).optional()),
    tasaInteresMensual: z
      .string()
      .optional()
      .transform((val) => (val ? parseMonto(val) : undefined))
      .pipe(z.number().min(0).max(100, validationMessages.tasa.range).optional()),
    valorInicial: optionalMonto,
  })
  .refine(creditoTodoONada, { message: creditoIncompletoMessage, path: ["saldoFinanciacion"] });
export type MotorcycleValues = z.infer<typeof motorcycleSchema>;

/** Registrar (o editar) una cuota, un abono parcial o un abono a capital. */
export const motorcyclePaymentFormSchema = z.object({
  tipo: z.enum(motorcyclePaymentTypeValues),
  monto: montoString.refine(positiveMonto, validationMessages.monto.positive),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
export type MotorcyclePaymentFormValues = z.infer<typeof motorcyclePaymentFormSchema>;

export const motorcyclePaymentSchema = z.object({
  tipo: z.enum(motorcyclePaymentTypeValues),
  monto: montoString.transform(toMonto).pipe(z.number().positive(validationMessages.monto.positive)),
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
  monto: montoString.transform(toMonto).pipe(z.number().positive(validationMessages.monto.positive)),
  fecha: z.string().min(1, validationMessages.fecha.required),
  descripcion: z.string().max(280).optional(),
});
