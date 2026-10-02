import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { fetchEditHistory } from "@/lib/audit-log";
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
  const { data: debt } = await supabase
    .from("debt")
    .select(
      "id, acreedor, monto_inicial, saldo_pendiente, estado, fecha_inicio, fecha_vencimiento, cuota_pactada, frecuencia"
    )
    .eq("id", id)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (!debt) {
    notFound();
  }

  const { data: payments } = await supabase
    .from("debt_payment")
    .select("id, monto, fecha, estado")
    .eq("debt_id", id)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });

  const edits = await fetchEditHistory(supabase, "debt", id);

  return (
    <DebtDetailView
      debt={{
        ...debt,
        monto_inicial: Number(debt.monto_inicial),
        saldo_pendiente: Number(debt.saldo_pendiente),
        cuota_pactada: debt.cuota_pactada != null ? Number(debt.cuota_pactada) : null,
      }}
      payments={(payments ?? []).map((p) => ({ ...p, monto: Number(p.monto) }))}
      edits={edits}
    />
  );
}
