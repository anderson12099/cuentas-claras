import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { HideableAmount } from "@/components/app/hideable-amount";
import { dashboardMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

const SALDO_BAJO_UMBRAL = 600_000;

interface BalanceCardsProps {
  saldoPeriodo: number;
  deudaPendiente: number;
}

/**
 * "Saldo" pasó de ser el acumulado de toda la vida (saldo_total de
 * `titular_dashboard`) a ser el neto del período activo: ingresos del
 * período − gastos del período (pedido del usuario, 2026-10-02, tras la
 * confusión de ver "Saldo total" más alto que el "Gasto" de un solo mes).
 * Comparte el mismo período que la tarjeta "Gasto" (mismos `mode/mes/anio`
 * calculados una sola vez en page.tsx) — un solo filtro para ambas.
 *
 * Se pinta en rojo (`text-destructive`) cuando queda por debajo de
 * $600.000 — alerta simple de "vas corto este período" — y es ocultable con
 * el mismo ojito que ya existe en /movimientos (`useAmountVisibility`: una
 * sola preferencia de "ocultar montos" para toda la app, no una por tarjeta).
 *
 * "Deuda pendiente" sigue siendo el estado actual de la cuenta (no es "por
 * período"), así que no comparte filtro ni color condicional.
 */
export function BalanceCards({ saldoPeriodo, deudaPendiente }: BalanceCardsProps) {
  const saldoBajo = saldoPeriodo < SALDO_BAJO_UMBRAL;

  return (
    <div className="grid grid-cols-2 gap-3">
      {/* min-w-0 en cada Card: son ítems de grid, y sin esto un monto largo
          en pantallas angostas fuerza la columna a desbordarse en vez de
          truncar (mismo patrón que el bug del diálogo de registro). */}
      <Card className="min-w-0">
        <CardHeader>
          <CardDescription>{dashboardMessages.saldo}</CardDescription>
          <CardTitle className="truncate text-xl sm:text-2xl">
            <HideableAmount
              amount={saldoPeriodo}
              className={cn(saldoBajo ? "text-destructive" : "text-info")}
              hideLabel={dashboardMessages.hideAmount}
              showLabel={dashboardMessages.showAmount}
            />
          </CardTitle>
        </CardHeader>
      </Card>
      <Card className="min-w-0">
        <CardHeader>
          <CardDescription>{dashboardMessages.debtPending}</CardDescription>
          <CardTitle className="truncate text-xl sm:text-2xl">
            {formatCurrency(deudaPendiente)}
          </CardTitle>
        </CardHeader>
      </Card>
    </div>
  );
}
