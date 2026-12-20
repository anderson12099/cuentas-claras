import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { fetchEditHistory } from "@/lib/audit-log";
import { SavingsGoalDialog } from "@/components/app/create-savings-goal-dialog";
import { SavingsGoalDetailView, type SavingsGoalDetail } from "@/components/app/savings-goal-detail";
import { VoidedEntities } from "@/components/app/void-entity";
import { formatCurrency } from "@/lib/format";
import { savingsMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

/**
 * Ahorros: la meta elegida (?meta=) con su historial. Si hay más de una, se
 * cambia con los chips. Las inactivas siguen accesibles para corregir sus
 * aportes o reactivarlas.
 */
export default async function AhorrosPage({
  searchParams,
}: {
  searchParams: Promise<{ meta?: string }>;
}) {
  const { meta } = await searchParams;
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);

  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const { data, error } = await supabase
    .from("savings_goal")
    .select("id, nombre, monto_objetivo, total_ahorrado, fecha_objetivo, estado")
    .eq("titular_id", titular.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`No se pudieron leer las metas: ${error.message}`);

  const all = (data ?? []).map((g) => ({
    ...g,
    monto_objetivo: Number(g.monto_objetivo),
    total_ahorrado: Number(g.total_ahorrado),
  }));
  const vigentes = all.filter((g) => g.estado === "activa" || g.estado === "cumplida");
  const inactivas = all.filter((g) => g.estado === "archivada");
  const goal: SavingsGoalDetail | undefined =
    [...vigentes, ...inactivas].find((g) => g.id === meta) ?? vigentes[0];

  let detail: React.ReactNode = (
    <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
      {savingsMessages.empty}
    </p>
  );
  if (goal) {
    const [{ data: contributions, error: contributionsError }, edits] = await Promise.all([
      supabase
        .from("savings_contribution")
        .select("id, tipo, monto, fecha, estado")
        .eq("savings_goal_id", goal.id)
        .order("fecha", { ascending: false })
        .order("created_at", { ascending: false }),
      fetchEditHistory(supabase, "savings_goal", goal.id),
    ]);
    if (contributionsError) {
      throw new Error(`No se pudieron leer los aportes: ${contributionsError.message}`);
    }
    detail = (
      <SavingsGoalDetailView
        key={goal.id}
        goal={goal}
        contributions={(contributions ?? []).map((c) => ({ ...c, monto: Number(c.monto) }))}
        edits={edits}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground lg:text-2xl">
          {savingsMessages.title}
        </h1>
        <SavingsGoalDialog />
      </div>

      {vigentes.length > 1 && (
        <nav aria-label={savingsMessages.goalsLabel} className="-mx-1 flex gap-2 overflow-x-auto p-1">
          {vigentes.map((g) => (
            <Link
              key={g.id}
              href={`/ahorros?meta=${g.id}`}
              aria-current={g.id === goal?.id ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 max-w-60 shrink-0 items-center rounded-full border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                g.id === goal?.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-foreground hover:bg-muted"
              )}
            >
              <span className="truncate">{g.nombre}</span>
            </Link>
          ))}
        </nav>
      )}

      {detail}

      {inactivas.length > 0 && (
        <details open={goal?.estado === "archivada" || vigentes.length === 0}>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-foreground">
            {savingsMessages.inactiveCount(inactivas.length)}
          </summary>
          <ul className="divide-y divide-border rounded-xl border border-border px-4">
            {inactivas.map((g) => (
              <li key={g.id}>
                <Link
                  href={`/ahorros?meta=${g.id}`}
                  className="flex min-h-14 min-w-0 items-center justify-between gap-3 py-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="min-w-0 truncate font-medium text-foreground">{g.nombre}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {formatCurrency(g.total_ahorrado)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      <VoidedEntities
        items={all
          .filter((g) => g.estado === "anulada")
          .map((g) => ({ id: g.id, nombre: g.nombre, monto: g.monto_objetivo }))}
      />
    </div>
  );
}
