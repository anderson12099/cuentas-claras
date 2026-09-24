"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { transactionSchema } from "@/lib/validations/transaction";

export interface ActionResult {
  success: boolean;
  error?: string;
  monto?: number;
  transactionId?: string;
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
    return { success: false, error: error.message };
  }

  revalidatePath("/", "layout");
  return { success: true, monto, transactionId: inserted.id };
}

/**
 * Anula un movimiento (nunca borrado físico — regla 17 de CLAUDE.md). Se usa
 * tanto desde el "Deshacer" del registro rápido como desde una anulación
 * manual futura en la lista de movimientos.
 */
export async function undoTransaction(transactionId: string): Promise<ActionResult> {
  const supabase = await createClient();

  const { error } = await supabase
    .from("transaction")
    .update({ estado: "anulado" })
    .eq("id", transactionId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/", "layout");
  return { success: true };
}
