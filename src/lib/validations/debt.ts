import { z } from "zod";
import { parseMonto } from "@/lib/validations/monto";
import { cardMessages, validationMessages } from "@/config/messages";

export const debtFrequencyValues = ["semanal", "quincenal", "mensual", "unico"] as const;
export type DebtFrequency = (typeof debtFrequencyValues)[number];

const montoString = z.string().min(1, validationMessages.monto.required);
const positiveMonto = (val: string) => parseMonto(val) > 0;
const nonNegativeMonto = (val: string) => parseMonto(val) >= 0;

const debtBaseShape = {
  acreedor: z.string().trim().min(1, validationMessages.acreedor.required),
  descripcion: z.string().trim().max(200, "Máximo 200 caracteres").optional(),
  fechaInicio: z.string().min(1, validationMessages.fecha.required),
  fechaVencimiento: z.string().optional().or(z.literal("")),
  frecuencia: z.enum(debtFrequencyValues).optional().or(z.literal("")),
  esTarjeta: z.boolean(),
};

/** Una tarjeta puede empezar sin saldo; una deuda normal, no. */
const inicialOk = (v: { esTarjeta: boolean; montoInicial: string | number }) =>
  v.esTarjeta || (typeof v.montoInicial === "number" ? v.montoInicial : parseMonto(v.montoInicial)) > 0;
const inicialError = { message: validationMessages.monto.positive, path: ["montoInicial"] };

/** Formulario (cliente): montos siguen como texto mientras el usuario escribe. */
const debtFormShape = {
  ...debtBaseShape,
  montoInicial: montoString.refine(nonNegativeMonto, validationMessages.monto.positive),
  cuotaPactada: z
    .string()
    .optional()
    .refine((val) => !val || positiveMonto(val), validationMessages.monto.positive),
};
export const debtFormSchema = z.object(debtFormShape).refine(inicialOk, inicialError);
export type DebtFormValues = z.infer<typeof debtFormSchema>;

/** Servidor: normaliza montos a `number` antes de tocar la base de datos. */
const debtShape = {
  ...debtBaseShape,
  montoInicial: montoString
    .transform((val) => parseMonto(val))
    .pipe(z.number().nonnegative(validationMessages.monto.positive)),
  cuotaPactada: z
    .string()
    .optional()
    .transform((val) => (val ? parseMonto(val) : undefined))
    .pipe(z.number().positive(validationMessages.monto.positive).optional()),
};
export const debtSchema = z.object(debtShape).refine(inicialOk, inicialError);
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
  ...debtFormShape,
  saldoPendiente: montoString.refine(nonNegativeMonto, validationMessages.monto.positive),
}).refine(inicialOk, inicialError);
export type DebtEditFormValues = z.infer<typeof debtEditFormSchema>;

export const debtEditSchema = z.object({
  ...debtShape,
  saldoPendiente: montoString
    .transform((val) => parseMonto(val))
    .pipe(z.number().nonnegative(validationMessages.monto.positive)),
}).refine(inicialOk, inicialError);
export type DebtEditValues = z.infer<typeof debtEditSchema>;

/** Registrar un abono a una deuda existente. */
export const debtPaymentSchema = z.object({
  monto: montoString
    .transform((val) => parseMonto(val))
    .pipe(z.number().positive(validationMessages.monto.positive)),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
export const debtPaymentFormSchema = z.object({
  monto: montoString.refine(positiveMonto, validationMessages.monto.positive),
  fecha: z.string().min(1, validationMessages.fecha.required),
});
export type DebtPaymentFormValues = z.infer<typeof debtPaymentFormSchema>;

/** Compra con tarjeta. `para`: "" = mía, "t:<titular>", "otra" (por nombre) o "l:<préstamo>". */
export const cardPurchaseSchema = debtPaymentSchema
  .extend({
    descripcion: z.string().trim().max(200, "Máximo 200 caracteres"),
    categoryId: z.string().uuid().or(z.literal("")),
    cuotas: z.coerce.number().int().min(1).max(60),
    para: z.string().regex(/^(otra|[tl]:[0-9a-f-]{36})?$/),
    persona: z.string().trim().max(80),
  })
  .refine((v) => v.para !== "otra" || v.persona.length > 0, {
    message: cardMessages.personaRequired,
    path: ["persona"],
  });
