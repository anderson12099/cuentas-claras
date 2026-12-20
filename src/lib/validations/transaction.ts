import { z } from "zod";
import { parseMonto } from "@/lib/validations/monto";
import { validationMessages } from "@/config/messages";

export const transactionTypeValues = ["gasto", "ingreso"] as const;
export type TransactionType = (typeof transactionTypeValues)[number];

const montoString = z.string().min(1, validationMessages.monto.required);

const baseShape = {
  tipo: z.enum(transactionTypeValues),
  accountId: z.string().uuid(validationMessages.cuenta.required),
  categoryId: z.string().optional().or(z.literal("")),
  fecha: z.string().min(1, validationMessages.fecha.required),
  descripcion: z.string().max(280).optional(),
};

/**
 * Validación del formulario (cliente) — el monto sigue siendo texto
 * (permite formatear mientras el usuario escribe), solo se confirma que sea
 * un número positivo, sin transformarlo todavía.
 */
export const transactionFormSchema = z.object({
  ...baseShape,
  monto: montoString.refine(
    (val) => parseMonto(val) > 0,
    validationMessages.monto.positive
  ),
});
export type TransactionFormValues = z.infer<typeof transactionFormSchema>;

/**
 * Validación del servidor — además normaliza el monto a `number`. Es la
 * fuente de verdad real antes de tocar la base de datos (el `CHECK monto >
 * 0` de la tabla `transaction` es la última línea de defensa, no la única).
 */
export const transactionSchema = z.object({
  ...baseShape,
  monto: montoString
    .transform((val) => parseMonto(val))
    .pipe(z.number().positive(validationMessages.monto.positive)),
});
export type TransactionValues = z.infer<typeof transactionSchema>;
