"use server";

import { dbError } from "@/lib/db-error";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_USER_SETTINGS } from "@/lib/settings";
import { z } from "zod";
import { FONT_KEYS, HEX_RE, LOGO_MAX_BYTES, detectImageType } from "@/lib/appearance";
import {
  alertThresholdsSchema,
  budgetPercentagesSchema,
  categorySchema,
} from "@/lib/validations/settings";

/**
 * Ajustes por login (docs/05 R7). Porcentajes y umbrales viven en
 * `user_settings` (0015, RLS user_id = auth.uid()) y son iguales para todos
 * los titulares (REQUISITO e). Las categorías ya eran por login (0001).
 */

export interface SettingsActionResult {
  success: boolean;
  error?: string;
  categoryId?: string;
}

async function upsertSettings(values: Record<string, number | string | null>): Promise<SettingsActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No se encontró la sesión — vuelve a iniciar sesión." };
  }

  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: user.id, ...values, updated_at: new Date().toISOString() });
  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidatePath("/", "layout");
  return { success: true };
}

/** R7.4 / QA16: cuatro enteros 0-100 que suman exactamente 100. */
export async function updateBudgetPercentages(formData: FormData): Promise<SettingsActionResult> {
  const parsed = budgetPercentagesSchema.safeParse({
    necesidades: formData.get("necesidades"),
    futuro: formData.get("futuro"),
    metas: formData.get("metas"),
    ocio: formData.get("ocio"),
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  return upsertSettings({
    pct_necesidades: parsed.data.necesidades,
    pct_futuro: parsed.data.futuro,
    pct_metas: parsed.data.metas,
    pct_ocio: parsed.data.ocio,
  });
}

/** Botón "Restablecer" de R7.4: vuelve a 50/20/20/10. */
export async function resetBudgetPercentages(): Promise<SettingsActionResult> {
  const p = DEFAULT_USER_SETTINGS.percentages;
  return upsertSettings({
    pct_necesidades: p.necesidades,
    pct_futuro: p.futuro,
    pct_metas: p.metas,
    pct_ocio: p.ocio,
  });
}

/** R7.5 / QA17: umbral de saldo bajo (COP) y meta de ahorro (%). */
export async function updateAlertThresholds(formData: FormData): Promise<SettingsActionResult> {
  const parsed = alertThresholdsSchema.safeParse({
    umbralSaldoBajo: formData.get("umbralSaldoBajo"),
    metaAhorroPct: formData.get("metaAhorroPct"),
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  return upsertSettings({
    umbral_saldo_bajo: parsed.data.umbralSaldoBajo,
    meta_ahorro_pct: parsed.data.metaAhorroPct,
  });
}

function parseCategory(formData: FormData) {
  return categorySchema.safeParse({
    nombre: formData.get("nombre"),
    tipoMovimiento: formData.get("tipoMovimiento") || undefined,
    grupoPresupuesto: formData.get("grupoPresupuesto") ?? "",
  });
}

/** R7.3: crear categoría del login (nombre único entre las activas, 0001). */
export async function createCategory(formData: FormData): Promise<SettingsActionResult> {
  const parsed = parseCategory(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "No se encontró la sesión — vuelve a iniciar sesión." };
  }

  const { data, error } = await supabase
    .from("category")
    .insert({
      user_id: user.id,
      nombre: parsed.data.nombre,
      tipo_movimiento: parsed.data.tipoMovimiento,
      grupo_presupuesto: parsed.data.grupoPresupuesto || null,
    })
    .select("id")
    .single();
  if (error) {
    return {
      success: false,
      error: error.code === "23505" ? "Ya existe una categoría activa con ese nombre." : dbError(error),
    };
  }
  revalidatePath("/", "layout");
  return { success: true, categoryId: data.id };
}

/**
 * R7.3: renombrar y/o cambiar el grupo de presupuesto. Las categorías del
 * sistema ("Moto", "Pago de deudas", "Ahorro") solo se reclasifican: no se
 * renombran (SUPUESTO R7.3), porque los movimientos generados las buscan por
 * nombre. Cambiar el grupo afecta todos los períodos (lo avisa la UI).
 */
export async function updateCategory(
  categoryId: string,
  formData: FormData
): Promise<SettingsActionResult> {
  const parsed = parseCategory(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("category")
    .select("id, nombre, sistema")
    .eq("id", categoryId)
    .eq("estado", "activo")
    .maybeSingle();
  if (!current) {
    return { success: false, error: "La categoría seleccionada no es válida." };
  }
  if (current.sistema && current.nombre !== parsed.data.nombre) {
    return { success: false, error: "Las categorías del sistema no se pueden renombrar." };
  }

  const { error } = await supabase
    .from("category")
    .update({
      nombre: parsed.data.nombre,
      grupo_presupuesto: parsed.data.grupoPresupuesto || null,
    })
    .eq("id", categoryId);
  if (error) {
    return {
      success: false,
      error: error.code === "23505" ? "Ya existe una categoría activa con ese nombre." : dbError(error),
    };
  }
  revalidatePath("/", "layout");
  return { success: true, categoryId };
}

/**
 * R7.3: archivar (no sale en el registro rápido; los movimientos viejos la
 * siguen mostrando y sumando). Las del sistema no se archivan.
 */
export async function archiveCategory(categoryId: string): Promise<SettingsActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("category")
    .update({ estado: "archivado" })
    .eq("id", categoryId)
    .eq("estado", "activo")
    .eq("sistema", false)
    .select("id");
  if (error) {
    return { success: false, error: dbError(error) };
  }
  if (!data?.length) {
    return { success: false, error: "Esta categoría no se puede archivar." };
  }
  revalidatePath("/", "layout");
  return { success: true, categoryId };
}

/* ------------------------------------------------------------------ */
/* Apariencia (0017): tipografía, colores, nombre y logo — por login.   */
/* ------------------------------------------------------------------ */

// "" = valor por defecto (NULL en la base). Mismas reglas que los CHECK de 0017.
const optionalHex = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || HEX_RE.test(v), "Usa un color hex de 6 dígitos, p. ej. #2563eb.");

const appearanceSchema = z.object({
  fontKey: z.enum(FONT_KEYS).or(z.literal("")),
  colorPrimary: optionalHex,
  colorAccent: optionalHex,
});

/** Tipografía + color principal y de acento. */
export async function updateAppearance(formData: FormData): Promise<SettingsActionResult> {
  const parsed = appearanceSchema.safeParse({
    fontKey: formData.get("fontKey") ?? "",
    colorPrimary: formData.get("colorPrimary") ?? "",
    colorAccent: formData.get("colorAccent") ?? "",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  return upsertSettings({
    font_key: parsed.data.fontKey || null,
    color_primary: parsed.data.colorPrimary || null,
    color_accent: parsed.data.colorAccent || null,
  });
}

/** "Volver a los de siempre": tipografía y colores por defecto (logo y nombre tienen su propio "Quitar"). */
export async function resetAppearance(): Promise<SettingsActionResult> {
  return upsertSettings({ font_key: null, color_primary: null, color_accent: null });
}

const appNameSchema = z.string().trim().max(30, "Máximo 30 caracteres.");

/** Nombre de la app en el encabezado; vacío = "Cuentas Claras". */
export async function updateAppName(formData: FormData): Promise<SettingsActionResult> {
  const parsed = appNameSchema.safeParse(formData.get("appName") ?? "");
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  return upsertSettings({ app_name: parsed.data || null });
}

/**
 * Logo: PNG/JPEG/WebP de máximo 200 KB. El tipo se valida por los bytes del
 * archivo (no por el MIME ni la extensión que manda el navegador) y SVG queda
 * fuera porque puede llevar scripts. Se guarda como data URL en user_settings.
 */
export async function updateLogo(formData: FormData): Promise<SettingsActionResult> {
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { success: false, error: "Elige una imagen." };
  }
  if (file.size > LOGO_MAX_BYTES) {
    return { success: false, error: "La imagen pesa más de 200 KB. Usa una más liviana." };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) {
    return { success: false, error: "Solo se aceptan imágenes PNG, JPG o WebP." };
  }
  return upsertSettings({
    logo_data_url: `data:${type};base64,${Buffer.from(bytes).toString("base64")}`,
  });
}

/** "Quitar": vuelve al logo por defecto. */
export async function removeLogo(): Promise<SettingsActionResult> {
  return upsertSettings({ logo_data_url: null });
}
