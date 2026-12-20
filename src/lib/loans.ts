import { formatCurrency } from "@/lib/format";
import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface LoanRow {
  id: string;
  titular_id: string;
  deudor_titular_id: string | null;
  persona_entidad: string;
  concepto: string | null;
  monto: number;
  saldo_pendiente: number;
  fecha: string;
  fecha_vencimiento: string | null;
  cuota_sugerida: number | null;
  frecuencia: string | null;
  tipo_interes: "ninguno" | "porcentaje_mensual" | "monto_fijo";
  valor_interes: number | null;
  estado: "activo" | "pagado" | "anulado";
  notas: string | null;
  /** "otorgado" = el titular activo prestó; "recibido" = el titular activo es el deudor. */
  rol: "otorgado" | "recibido";
}

const LOAN_COLUMNS =
  "id, titular_id, deudor_titular_id, persona_entidad, concepto, monto, saldo_pendiente, fecha, fecha_vencimiento, cuota_sugerida, frecuencia, tipo_interes, valor_interes, estado, notas";

/**
 * Préstamos visibles para el titular activo (docs/05 R4b.3): los que otorgó
 * y los que debe como deudor-titular. RLS solo garantiza que sean del mismo
 * login; el filtro por titular activo se hace aquí, explícito.
 *
 * Antes de leer, liquida los intereses mensuales vencidos
 * (`accrue_loans_interest`, 0013) — es el "cálculo al leer" que evita un cron.
 */
export async function fetchLoans(
  supabase: SupabaseServerClient,
  titularId: string
): Promise<LoanRow[]> {
  await supabase.rpc("accrue_loans_interest");

  const { data, error } = await supabase
    .from("loan")
    .select(LOAN_COLUMNS)
    .or(`titular_id.eq.${titularId},deudor_titular_id.eq.${titularId}`)
    .order("estado", { ascending: true })
    .order("fecha", { ascending: false });

  if (error) throw new Error(`No se pudieron leer los préstamos: ${error.message}`);

  return (data ?? []).map((l) => ({
    ...l,
    monto: Number(l.monto),
    saldo_pendiente: Number(l.saldo_pendiente),
    cuota_sugerida: l.cuota_sugerida != null ? Number(l.cuota_sugerida) : null,
    valor_interes: l.valor_interes != null ? Number(l.valor_interes) : null,
    rol: l.titular_id === titularId ? "otorgado" : "recibido",
  })) as LoanRow[];
}

/**
 * Un préstamo del titular activo (como prestamista o como deudor). Devuelve
 * null si no le corresponde — las actions lo usan para no confiar en el id que
 * llega del cliente.
 */
export async function getLoanForTitular(
  supabase: SupabaseServerClient,
  loanId: string,
  titularId: string
) {
  const { data } = await supabase
    .from("loan")
    .select("id, titular_id, deudor_titular_id, tipo_interes")
    .eq("id", loanId)
    .or(`titular_id.eq.${titularId},deudor_titular_id.eq.${titularId}`)
    .maybeSingle();
  return data;
}

/** Préstamos que el titular activo hizo, aún sin pagar y sin compra de tarjeta enlazada (0021). */
export function linkableLoans(loans: LoanRow[], linked: Set<string | null>) {
  return loans
    .filter((l) => l.rol === "otorgado" && l.estado === "activo" && !linked.has(l.id))
    .map((l) => ({
      id: l.id,
      nombre: `${[l.concepto, l.persona_entidad].filter(Boolean).join(" · ")} (${formatCurrency(l.monto)})`,
    }));
}
