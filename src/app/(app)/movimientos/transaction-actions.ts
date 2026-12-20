"use server";

import { dbError } from "@/lib/db-error";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { duplicateMessages } from "@/config/messages";
import { formatCurrency, formatDate } from "@/lib/format";
import { transactionSchema } from "@/lib/validations/transaction";

export interface ActionResult {
  success: boolean;
  error?: string;
  monto?: number;
  transactionId?: string;
  /** No se guardó: hay que confirmar este texto y reenviar con `confirmado`. */
  needsConfirm?: string;
}

/**
 * Registra un movimiento (gasto o ingreso) para el titular activo. El saldo
 * nunca se calcula aquí ni en el cliente — solo se inserta el movimiento; el
 * saldo lo deriva siempre la vista `account_balance` (docs/08-modelo-datos.md §18).
 */
export async function createTransaction(formData: FormData): Promise<ActionResult> {
  const parsed = transactionSchema.safeParse({
    tipo: formData.get("tipo"),
    monto: formData.get("monto"),
    accountId: formData.get("accountId"),
    categoryId: formData.get("categoryId") ?? "",
    fecha: formData.get("fecha"),
    descripcion: formData.get("descripcion") ?? "",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  const { tipo, monto, accountId, categoryId, fecha, descripcion } = parsed.data;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return { success: false, error: "No hay un titular activo." };
  }

  // La cuenta debe pertenecer al titular activo — no se confía en que el
  // cliente solo ofrezca cuentas válidas (defensa además de la UI).
  const { data: account, error: accountError } = await supabase
    .from("account")
    .select("id")
    .eq("id", accountId)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (accountError || !account) {
    return { success: false, error: "La cuenta seleccionada no es válida." };
  }

  // Mismo monto, en ±3 días, que un pago ya registrado en Moto/Deudas/Préstamos/
  // Ahorros (su movimiento se generó solo): probablemente es el mismo pago.
  if (formData.get("confirmado") !== "1") {
    const shift = (days: number) =>
      new Date(Date.parse(`${fecha}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
    const { data: similares } = await supabase
      .from("transaction")
      .select("fecha, descripcion")
      .eq("titular_id", titular.id)
      .eq("estado", "activo")
      .eq("tipo", tipo)
      .not("origen_tipo", "is", null)
      .eq("monto", monto)
      .gte("fecha", shift(-3))
      .lte("fecha", shift(3))
      .limit(1);
    const similar = similares?.[0];
    if (similar) {
      return {
        success: false,
        needsConfirm: duplicateMessages.found(
          formatCurrency(monto),
          similar.descripcion ?? "registrado en su módulo",
          formatDate(similar.fecha)
        ),
      };
    }
  }

  const { data: inserted, error } = await supabase
    .from("transaction")
    .insert({
      titular_id: titular.id,
      account_id: accountId,
      category_id: categoryId || null,
      tipo,
      monto,
      fecha,
      descripcion: descripcion || null,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: dbError(error) };
  }

  revalidatePath("/", "layout");
  return { success: true, monto, transactionId: inserted.id };
}

/**
 * Un movimiento manual del titular activo, todavía activo. Los movimientos
 * generados por un pago, gasto de moto o aporte (`origen_id`) no se editan ni
 * se anulan aquí: se hace desde su origen (R2.12), que los mantiene en la
 * misma operación de base de datos.
 */
async function getEditableTransaction(transactionId: string) {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) return { supabase, error: "No hay un titular activo." };

  const { data: tx } = await supabase
    .from("transaction")
    .select("id, estado, origen_tipo")
    .eq("id", transactionId)
    .eq("titular_id", titular.id)
    .maybeSingle();
  if (!tx) return { supabase, error: "El movimiento seleccionado no es válido." };
  if (tx.origen_tipo) {
    return {
      supabase,
      error: "Este movimiento se generó desde Deudas, Moto, Préstamos o Ahorros: edítalo o anúlalo allí.",
    };
  }
  if (tx.estado !== "activo") {
    return { supabase, error: "Un movimiento anulado no se puede modificar." };
  }
  return { supabase, titular, tx };
}

/**
 * Edita un movimiento manual (R6.1): monto, fecha, categoría, cuenta,
 * descripción y tipo. Cada campo cambiado queda en `audit_log` por trigger
 * (0014), en la misma transacción que el cambio — nunca "editar y listo".
 */
export async function updateTransaction(
  transactionId: string,
  formData: FormData
): Promise<ActionResult> {
  const parsed = transactionSchema.safeParse({
    tipo: formData.get("tipo"),
    monto: formData.get("monto"),
    accountId: formData.get("accountId"),
    categoryId: formData.get("categoryId") ?? "",
    fecha: formData.get("fecha"),
    descripcion: formData.get("descripcion") ?? "",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }
  const { tipo, monto, accountId, categoryId, fecha, descripcion } = parsed.data;

  const { supabase, titular, tx, error: lookupError } = await getEditableTransaction(transactionId);
  if (!tx || !titular) return { success: false, error: lookupError };

  const { data: account } = await supabase
    .from("account")
    .select("id")
    .eq("id", accountId)
    .eq("titular_id", titular.id)
    .maybeSingle();
  if (!account) {
    return { success: false, error: "La cuenta seleccionada no es válida." };
  }

  const { error } = await supabase
    .from("transaction")
    .update({
      tipo,
      monto,
      account_id: accountId,
      category_id: categoryId || null,
      fecha,
      descripcion: descripcion || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", transactionId)
    .eq("titular_id", titular.id)
    .eq("estado", "activo");

  if (error) {
    return { success: false, error: dbError(error) };
  }
  revalidatePath("/", "layout");
  return { success: true, monto, transactionId };
}

/**
 * Anula un movimiento manual (nunca borrado físico — regla 17 de CLAUDE.md).
 * Se usa desde el "Deshacer" del registro rápido y desde la lista.
 */
export async function undoTransaction(transactionId: string): Promise<ActionResult> {
  const { supabase, tx, error: lookupError } = await getEditableTransaction(transactionId);
  if (!tx) return { success: false, error: lookupError };

  const { error } = await supabase
    .from("transaction")
    .update({ estado: "anulado" })
    .eq("id", transactionId)
    .eq("estado", "activo");

  if (error) {
    return { success: false, error: dbError(error) };
  }

  revalidatePath("/", "layout");
  return { success: true };
}
