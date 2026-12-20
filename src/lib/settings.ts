import type { createClient } from "@/lib/supabase/server";
import { DEFAULT_BUDGET_PERCENTAGES, type BudgetPercentages } from "@/lib/budget";
import type { Appearance } from "@/lib/appearance";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Ajustes por login, iguales para todos los titulares (docs/05 R7.4-R7.5,
 * REQUISITO e). Tabla `user_settings` (0015_ajustes.sql); si el login nunca
 * guardó nada se devuelven los valores por defecto. Ocultar montos y tema
 * son por dispositivo y no viven aquí (R7.6-R7.7).
 */
export interface UserSettings {
  percentages: BudgetPercentages;
  /** Alerta de saldo bajo, en COP (defecto $600.000). */
  umbralSaldoBajo: number;
  /** Meta de ahorro sugerida, % del ingreso (defecto 15%). */
  metaAhorroPct: number;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  percentages: DEFAULT_BUDGET_PERCENTAGES,
  umbralSaldoBajo: 600000,
  metaAhorroPct: 15,
};

export async function getUserSettings(supabase: SupabaseServerClient): Promise<UserSettings> {
  const { data } = await supabase
    .from("user_settings")
    .select("pct_necesidades, pct_futuro, pct_metas, pct_ocio, umbral_saldo_bajo, meta_ahorro_pct")
    .maybeSingle();

  // Sin fila (o 0015 aún sin correr): valores por defecto, nunca rompe el inicio.
  if (!data) return DEFAULT_USER_SETTINGS;

  return {
    percentages: {
      necesidades: data.pct_necesidades,
      futuro: data.pct_futuro,
      metas: data.pct_metas,
      ocio: data.pct_ocio,
    },
    umbralSaldoBajo: Number(data.umbral_saldo_bajo),
    metaAhorroPct: data.meta_ahorro_pct,
  };
}

/** Apariencia por login (0017_apariencia.sql). NULL = valor por defecto. */
export interface AppearanceSettings extends Appearance {
  appName: string | null;
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  fontKey: null,
  primary: null,
  accent: null,
  logo: null,
  appName: null,
};

/**
 * Consulta aparte de getUserSettings: si 0017 aún no se corrió, el select de
 * columnas nuevas falla y solo la apariencia cae a sus valores por defecto,
 * sin arrastrar los porcentajes ni las alertas.
 */
export async function getAppearance(supabase: SupabaseServerClient): Promise<AppearanceSettings> {
  const { data } = await supabase
    .from("user_settings")
    .select("font_key, color_primary, color_accent, logo_data_url, app_name")
    .maybeSingle();
  if (!data) return DEFAULT_APPEARANCE;
  return {
    fontKey: data.font_key,
    primary: data.color_primary,
    accent: data.color_accent,
    logo: data.logo_data_url,
    appName: data.app_name,
  };
}
