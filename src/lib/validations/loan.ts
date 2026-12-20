import { z } from "zod";
import { parseMonto } from "@/lib/validations/monto";
import { validationMessages } from "@/config/messages";
import { debtFrequencyValues } from "@/lib/validations/debt";

/**
 * Préstamos que hace el titular activo (docs/05 R4b; 0013_prestamos.sql).
 * `ninguno` por defecto; `porcentaje_mensual` = % simple sobre el capital
 * pendiente, cobrado al cumplirse cada mes; `monto_fijo` = valor acordado que
 * se suma una sola vez al crear el préstamo.
 */
export const loanInterestTypeValues = ["ninguno", "porcentaje_mensual", "monto_fijo"] as const;
export type LoanInterestType = (typeof loanInterestTypeValues)[number];

const toMonto = (val: string) => parseMonto(val);
const montoRequired = z
  .string()
  .min(1, validationMessages.monto.required)
  .transform(toMonto)
  .pipe(z.number().positive(validationMessages.monto.positive));
const montoOptional = z
  .string()
  .optional()
  .transform((val) => (val ? toMonto(val) : undefined))
  .pipe(z.number().positive(validationMessages.monto.positive).optional());

export const loanSchema = z
  .object({
    // Deudor: otro titular del login (id) o, si no es titular, un nombre libre.
    deudorTitularId: z.string().uuid().optional().or(z.literal("")),
    personaEntidad: z.string().trim().max(80).optional().or(z.literal("")),
    concepto: z.string().trim().max(80).optional().or(z.literal("")),
    monto: montoRequired,
    fecha: z.string().min(1, validationMessages.fecha.required),
    fechaVencimiento: z.string().optional().or(z.literal("")),
    cuotaSugerida: montoOptional,
    frecuencia: z.enum(debtFrequencyValues).optional().or(z.literal("")),
    tipoInteres: z.enum(loanInterestTypeValues).default("ninguno"),
    // % (admite decimales, "2,5") o monto en COP según tipoInteres
    valorInteres: z
      .string()
      .optional()
      .transform((val) => (val ? parseMonto(val) : undefined))
      .pipe(z.number().positive("El interés debe ser mayor que cero.").optional()),
    notas: z.string().trim().max(280).optional().or(z.literal("")),
  })
  .refine((v) => v.deudorTitularId || v.personaEntidad, {
    message: "Elige un titular o escribe el nombre de quien recibe el préstamo.",
    path: ["personaEntidad"],
  })
  .refine((v) => (v.tipoInteres === "ninguno") === (v.valorInteres === undefined), {
    message: "Indica el valor del interés, o elige 'sin interés'.",
    path: ["valorInteres"],
  })
  .refine((v) => v.tipoInteres !== "porcentaje_mensual" || (v.valorInteres ?? 0) <= 100, {
    message: validationMessages.tasa.range,
    path: ["valorInteres"],
  });
export type LoanValues = z.infer<typeof loanSchema>;

/** Abono (o edición de un abono/cargo): monto y fecha. */
export const loanPaymentSchema = z.object({
  monto: montoRequired,
  fecha: z.string().min(1, validationMessages.fecha.required),
});
