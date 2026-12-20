import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { fetchEditHistory } from "@/lib/audit-log";
import { fetchLoans, linkableLoans } from "@/lib/loans";
import { DebtDetailView } from "@/components/app/debt-detail";

export default async function DebtDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);

  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  // Filtrar por titular_id además de RLS: RLS solo garantiza que la deuda
  // pertenezca a algún titular de este login, no al titular activo
  // seleccionado ahora mismo (varios titulares comparten el mismo login).
  const { data: debt, error } = await supabase
    .from("debt")
    .select("*") // "*": la página sigue abriendo si falta correr 0021
    .eq("id", id)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (error) throw new Error(`No se pudo leer la deuda: ${error.message}`);
  if (!debt) {
    notFound();
  }
  if (debt.estado === "anulada") {
    redirect("/deudas");
  }

  const esTarjeta = Boolean(debt.es_tarjeta);
  const [{ data: payments }, edits, purchasesRes, loans] = await Promise.all([
    supabase
      .from("debt_payment")
      .select("id, monto, fecha, estado, created_at")
      .eq("debt_id", id)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false }),
    fetchEditHistory(supabase, "debt", id),
    esTarjeta
      ? supabase
          .from("debt_purchase")
          .select(
            "id, monto, fecha, estado, created_at, descripcion, cuotas, category_id, loan_id, debt_id, category:category_id(nombre), debt!inner(titular_id)"
          )
          .eq("debt.titular_id", titular.id)
      : null,
    esTarjeta ? fetchLoans(supabase, titular.id) : [],
  ]);
  if (purchasesRes?.error) {
    throw new Error(`No se pudieron leer las compras: ${purchasesRes.error.message}`);
  }
  // Todas las tarjetas del titular: un préstamo ya enlazado en otra no se ofrece.
  const compras = purchasesRes?.data ?? [];
  const enlazados = new Set<string | null>(
    compras.filter((c) => c.estado === "activo").map((c) => c.loan_id)
  );
  const prestamo = new Map(loans.map((l) => [l.id, l]));

  return (
    <DebtDetailView
      debt={{
        ...debt,
        es_tarjeta: esTarjeta,
        monto_inicial: Number(debt.monto_inicial),
        saldo_pendiente: Number(debt.saldo_pendiente),
        cuota_pactada: debt.cuota_pactada != null ? Number(debt.cuota_pactada) : null,
      }}
      payments={(payments ?? []).map((p) => ({ ...p, monto: Number(p.monto) }))}
      purchases={compras
        .filter((c) => c.debt_id === id)
        .map((c) => {
          const loan = c.loan_id ? prestamo.get(c.loan_id) : undefined;
          return {
            id: c.id,
            monto: Number(c.monto),
            fecha: c.fecha,
            estado: c.estado,
            created_at: c.created_at,
            descripcion: c.descripcion,
            cuotas: c.cuotas,
            category_id: c.category_id,
            categoria: (c.category as unknown as { nombre: string } | null)?.nombre ?? null,
            prestamo: loan
              ? { persona: loan.persona_entidad, saldo: loan.saldo_pendiente }
              : null,
          };
        })}
      loans={linkableLoans(loans, enlazados)}
      edits={edits}
    />
  );
}
