import { z } from "zod";
import { parseMonto } from "@/lib/validations/monto";
import { BUDGET_GROUP_KEYS } from "@/lib/budget";

/** Ajustes por login (docs/05 R7.3-R7.5; 0015_ajustes.sql). */

const pct = z.coerce
  .number()
  .int("Usa números enteros.")
  .min(0, "Debe estar entre 0 y 100.")
  .max(100, "Debe estar entre 0 y 100.");

export const budgetPercentagesSchema = z
  .object({ necesidades: pct, futuro: pct, metas: pct, ocio: pct })
  .refine((v) => v.necesidades + v.futuro + v.metas + v.ocio === 100, {
    message: "Los cuatro porcentajes deben sumar exactamente 100.",
    path: ["necesidades"],
  });

export const alertThresholdsSchema = z.object({
  umbralSaldoBajo: z
    .string()
    .min(1, "Ingresa un monto.")
    .transform((val) => parseMonto(val))
    .pipe(z.number().int().nonnegative()),
  metaAhorroPct: pct,
});

export const titularNameSchema = z
  .string()
  .trim()
  .min(1, "Ingresa un nombre.")
  .max(60, "Máximo 60 caracteres.");

export const categorySchema = z.object({
  nombre: z.string().trim().min(1, "Ingresa un nombre.").max(40, "Máximo 40 caracteres."),
  tipoMovimiento: z.enum(["gasto", "ingreso", "ambos"]).default("gasto"),
  // "" = sin clasificar (no suma a ningún grupo del presupuesto)
  grupoPresupuesto: z.enum(BUDGET_GROUP_KEYS).optional().or(z.literal("")),
});
