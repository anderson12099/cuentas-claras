import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { budgetMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import type { BudgetGroupResult, BudgetPercentages } from "@/lib/budget";
import { cn } from "@/lib/utils";

/**
 * Presupuesto 50/20/20/10 del período activo (mismo período que "Saldo"/
 * "Gasto" en el dashboard) — una barra por grupo, siempre con los totales
 * ya calculados por page.tsx (nunca recalcula nada aquí).
 *
 * Sin ingreso registrado en el período no hay base para repartir — se
 * muestra un mensaje en vez de barras en 0 (evitaría una falsa sensación de
 * "ya gasté todo" cuando en realidad no hay con qué comparar).
 */
export function BudgetSection({
  groups,
  ingresoPeriodo,
  percentages,
}: {
  groups: BudgetGroupResult[];
  ingresoPeriodo: number;
  /** % de cada grupo, de Ajustes (por login, R7.4). */
  percentages: BudgetPercentages;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm font-semibold text-foreground">
          {budgetMessages.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {ingresoPeriodo <= 0 ? (
          <p className="text-sm text-muted-foreground">{budgetMessages.sinIngreso}</p>
        ) : (
          groups.map((group) => {
            const pct = Math.min(group.porcentajeUsado, 1) * 100;
            return (
              <div key={group.key} className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {budgetMessages.groups[group.key]} ({percentages[group.key]}%)
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-xs tabular-nums",
                      group.excedido ? "text-destructive" : "text-muted-foreground"
                    )}
                  >
                    {formatCurrency(group.gastado)} / {formatCurrency(group.presupuestado)}
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(pct)}
                  aria-label={budgetMessages.groups[group.key]}
                >
                  <div
                    className={cn(
                      "h-full rounded-full",
                      group.excedido ? "bg-destructive" : "bg-primary"
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {group.excedido && (
                  <p className="mt-1 text-xs text-destructive">{budgetMessages.excedido}</p>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
