import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { fetchEditHistory } from "@/lib/audit-log";
import { MotorcycleDetailView } from "@/components/app/motorcycle-detail";

export default async function MotorcycleDetailPage({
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

  // Filtrar por titular_id además de RLS — mismo criterio que /deudas/[id]:
  // RLS solo garantiza que la moto pertenezca a algún titular de este login,
  // no al titular activo seleccionado ahora mismo.
  const { data: moto } = await supabase
    .from("motorcycle")
    .select(
      "id, nombre, valor_inicial, saldo_financiacion, cuota_pactada, numero_total_cuotas, cuotas_restantes, tasa_interes_mensual, fecha_inicio, estado"
    )
    .eq("id", id)
    .eq("titular_id", titular.id)
    .maybeSingle();

  if (!moto) {
    notFound();
  }
  if (moto.estado === "anulada") {
    redirect("/moto");
  }

  const { data: payments } = await supabase
    .from("motorcycle_payment")
    .select(
      "id, tipo, monto, fecha, saldo_despues, interes_periodo, capital_periodo, cuotas_restantes_despues, estado"
    )
    .eq("motorcycle_id", id)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });

  // Gastos de mantenimiento (0010_motorcycle_expense.sql) — independientes
  // del crédito, se listan aparte, más recientes primero.
  const { data: expenses } = await supabase
    .from("motorcycle_expense")
    .select("id, categoria, monto, fecha, descripcion, estado")
    .eq("motorcycle_id", id)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });

  const edits = await fetchEditHistory(supabase, "motorcycle", id);

  return (
    <MotorcycleDetailView
      edits={edits}
      moto={{
        ...moto,
        valor_inicial: numOrNull(moto.valor_inicial),
        // null en una moto "solo gastos" (R4)
        saldo_financiacion: numOrNull(moto.saldo_financiacion),
        cuota_pactada: numOrNull(moto.cuota_pactada),
        tasa_interes_mensual: numOrNull(moto.tasa_interes_mensual),
      }}
      payments={(payments ?? []).map((p) => ({
        ...p,
        monto: Number(p.monto),
        saldo_despues: Number(p.saldo_despues),
        interes_periodo: p.interes_periodo != null ? Number(p.interes_periodo) : null,
        capital_periodo: p.capital_periodo != null ? Number(p.capital_periodo) : null,
      }))}
      expenses={(expenses ?? []).map((e) => ({
        ...e,
        monto: Number(e.monto),
      }))}
    />
  );
}

const numOrNull = (v: number | string | null) => (v != null ? Number(v) : null);
