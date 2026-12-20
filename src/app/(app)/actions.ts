"use server";

import { dbError } from "@/lib/db-error";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_TITULAR_COOKIE, getTitulares, type Titular } from "@/lib/titular";
import { titularMessages } from "@/config/messages";
import { titularNameSchema } from "@/lib/validations/settings";

const NOMBRE_EN_USO = "Ya existe un titular activo con ese nombre.";

/** R7.2 (SUPUESTO): nombre único por login entre los activos, sin distinguir mayúsculas. */
async function nombreEnUso(
  supabase: Awaited<ReturnType<typeof createClient>>,
  nombre: string,
  excluirId?: string
) {
  const { data } = await supabase.from("titular").select("id, nombre").eq("estado", "activo");
  const clave = nombre.trim().toLowerCase();
  return (data ?? []).some((t) => t.id !== excluirId && t.nombre.trim().toLowerCase() === clave);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export interface TitularActionResult {
  success: boolean;
  error?: string;
  titular?: Titular;
}

const ACTIVE_TITULAR_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  // 1 año — es una preferencia de navegación, no una sesión de seguridad;
  // si el titular se archiva o deja de existir, getActiveTitular ya cae al
  // primero disponible en vez de confiar ciegamente en el valor guardado.
  maxAge: 60 * 60 * 24 * 365,
};

/**
 * Cambia el titular activo de esta sesión de navegador (Caso de uso 0).
 * Verifica pertenencia contra la base antes de guardar la cookie — nunca se
 * confía en que el id que llega del cliente sea realmente del login actual.
 */
export async function setActiveTitular(titularId: string): Promise<TitularActionResult> {
  const supabase = await createClient();

  const { data: titular, error } = await supabase
    .from("titular")
    .select("id, nombre")
    .eq("id", titularId)
    .eq("estado", "activo")
    .maybeSingle();

  if (error || !titular) {
    return { success: false, error: titularMessages.invalidTitular };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_TITULAR_COOKIE, titular.id, ACTIVE_TITULAR_COOKIE_OPTIONS);

  revalidatePath("/", "layout");
  return { success: true, titular };
}

/**
 * Crea un nuevo titular para el login actual (p. ej. Alejandra, el segundo
 * titular real confirmado en el Excel — docs/01-analisis-excel.md §1) y le
 * abre una cuenta "Efectivo" por defecto, con el mismo criterio que el
 * trigger de registro (0003_defaults_movimientos.sql), para que pueda
 * recibir movimientos de inmediato. Las categorías no se duplican: ya son
 * compartidas por login (supuesto de docs/05-requisitos-funcionales.md).
 */
export async function createTitular(formData: FormData): Promise<TitularActionResult> {
  const nombre = String(formData.get("nombre") ?? "").trim();

  if (!nombre) {
    return { success: false, error: titularMessages.nameRequired };
  }
  if (nombre.length > 60) {
    return { success: false, error: titularMessages.nameTooLong };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: titularMessages.notAuthenticated };
  }

  const { data: titular, error } = await supabase
    .from("titular")
    .insert({ user_id: user.id, nombre })
    .select("id, nombre")
    .single();

  if (error || !titular) {
    return { success: false, error: error ? dbError(error) : titularMessages.createFailed };
  }

  const { error: accountError } = await supabase
    .from("account")
    .insert({ titular_id: titular.id, nombre: "Efectivo", tipo: "efectivo", saldo_inicial: 0 });

  if (accountError) {
    return {
      success: false,
      error: `${titularMessages.createdWithoutAccount}: ${dbError(accountError)}`,
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_TITULAR_COOKIE, titular.id, ACTIVE_TITULAR_COOKIE_OPTIONS);

  revalidatePath("/", "layout");
  return { success: true, titular };
}

/**
 * Renombra un titular (R7.2, QA18). El nombre anterior queda en audit_log por
 * trigger (0014), en la misma transacción del UPDATE.
 */
export async function renameTitular(
  titularId: string,
  formData: FormData
): Promise<TitularActionResult> {
  const parsed = titularNameSchema.safeParse(formData.get("nombre") ?? "");
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const nombre = parsed.data;

  const supabase = await createClient();
  if (await nombreEnUso(supabase, nombre, titularId)) {
    return { success: false, error: NOMBRE_EN_USO };
  }

  const { data: titular, error } = await supabase
    .from("titular")
    .update({ nombre, updated_at: new Date().toISOString() })
    .eq("id", titularId)
    .eq("estado", "activo")
    .select("id, nombre")
    .maybeSingle();

  if (error || !titular) {
    return { success: false, error: error ? dbError(error) : titularMessages.invalidTitular };
  }
  revalidatePath("/", "layout");
  return { success: true, titular };
}

/**
 * Archiva un titular (R7.2, SUPUESTOS): no si es el único activo ni si tiene
 * préstamos activos como deudor o prestamista. Sus datos se conservan; si era
 * el titular activo, getActiveTitular cae solo al primero que quede.
 */
export async function archiveTitular(titularId: string): Promise<TitularActionResult> {
  const supabase = await createClient();
  const titulares = await getTitulares(supabase);
  if (!titulares.some((t) => t.id === titularId)) {
    return { success: false, error: titularMessages.invalidTitular };
  }
  if (titulares.length <= 1) {
    return { success: false, error: "No se puede archivar el único titular activo." };
  }

  const { count } = await supabase
    .from("loan")
    .select("id", { count: "exact", head: true })
    .eq("estado", "activo")
    .or(`titular_id.eq.${titularId},deudor_titular_id.eq.${titularId}`);
  if (count) {
    return {
      success: false,
      error: "Este titular tiene préstamos activos (como deudor o prestamista). Sáldalos antes de archivarlo.",
    };
  }

  const { error } = await supabase
    .from("titular")
    .update({ estado: "archivado", updated_at: new Date().toISOString() })
    .eq("id", titularId);
  if (error) {
    return { success: false, error: dbError(error) };
  }

  const cookieStore = await cookies();
  if (cookieStore.get(ACTIVE_TITULAR_COOKIE)?.value === titularId) {
    cookieStore.delete(ACTIVE_TITULAR_COOKIE);
  }
  revalidatePath("/", "layout");
  return { success: true };
}
