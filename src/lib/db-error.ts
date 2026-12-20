/**
 * Traduce un error de Supabase/Postgres a un texto para el usuario. Solo pasan
 * tal cual los mensajes que lanzan nuestras propias funciones y triggers
 * (`raise exception`, código P0001), que ya están en español. El detalle
 * técnico queda en el log del servidor.
 */
const PENDING_MIGRATION = new Set(["PGRST202", "PGRST204", "PGRST205", "42703", "42P01", "42883"]);

export function dbError(error: { code?: string; message: string }): string {
  if (error.code === "P0001") return error.message;
  console.error("[db]", error.code, error.message);
  if (error.code && PENDING_MIGRATION.has(error.code)) {
    return "Falta actualizar la base de datos (hay migraciones pendientes). No se guardó nada.";
  }
  return "No se pudo completar la operación. Intenta de nuevo.";
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: "Correo o contraseña incorrectos.",
  email_not_confirmed: "Confirma tu correo antes de iniciar sesión.",
  user_already_exists: "Ya existe una cuenta con ese correo.",
  email_exists: "Ya existe una cuenta con ese correo.",
  weak_password: "La contraseña es muy débil. Usa una más larga.",
  over_request_rate_limit: "Demasiados intentos. Espera unos minutos.",
  over_email_send_rate_limit: "Demasiados intentos. Espera unos minutos.",
};

export function authError(error: { code?: string; message: string }): string {
  const known = error.code ? AUTH_MESSAGES[error.code] : undefined;
  if (known) return known;
  console.error("[auth]", error.code, error.message);
  return "No se pudo completar la operación. Intenta de nuevo.";
}
