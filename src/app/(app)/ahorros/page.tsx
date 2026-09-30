import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { CreateSavingsGoalDialog } from "@/components/app/create-savings-goal-dialog";
import {
  SavingsGoalDetailView,
  type SavingsGoalDetail,
  type SavingsContributionRow,
} from "@/components/app/savings-goal-detail";
import { savingsMessages } from "@/config/messages";

export default async function AhorrosPage() {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);

  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  // MVP: una sola meta simple por titular (docs/04-casos-de-uso.md caso 14) —
  // se toma la más reciente que no esté archivada, sin necesidad de una
  // pantalla de lista.
  const { data: goal } = await supabase
    .from("savings_goal")
    .select("id, nombre, monto_objetivo, total_ahorrado, fecha_objetivo, estado")
    .eq("titular_id", titular.id)
    .neq("estado", "archivada")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!goal) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {savingsMessages.title}
          </h1>
          <CreateSavingsGoalDialog />
        </div>
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {savingsMessages.empty}
        </p>
      </div>
    );
  }

  const { data: contributions } = await supabase
    .from("savings_contribution")
    .select("id, tipo, monto, fecha, estado")
    .eq("savings_goal_id", goal.id)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });

  const goalDetail: SavingsGoalDetail = {
    ...goal,
    monto_objetivo: Number(goal.monto_objetivo),
    total_ahorrado: Number(goal.total_ahorrado),
  };

  const contributionRows: SavingsContributionRow[] = (contributions ?? []).map((c) => ({
    ...c,
    monto: Number(c.monto),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">
        {savingsMessages.title}
      </h1>
      <SavingsGoalDetailView goal={goalDetail} contributions={contributionRows} />
    </div>
  );
}
