import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { dashboardMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";

interface BalanceCardsProps {
  saldoTotal: number;
  deudaPendiente: number;
}

/**
 * Solo los dos valores con fórmula ya definida (docs/08-modelo-datos.md §18,
 * vista `titular_dashboard`). Disponible/comprometido/patrimonio neto no se
 * muestran todavía — están bloqueados por §19 de ese documento, no se
 * inventa el cálculo aquí.
 */
export function BalanceCards({ saldoTotal, deudaPendiente }: BalanceCardsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {/* min-w-0 en cada Card: son ítems de grid, y sin esto un monto largo
          en pantallas angostas fuerza la columna a desbordarse en vez de
          truncar (mismo patrón que el bug del diálogo de registro). */}
      <Card className="min-w-0">
        <CardHeader>
          <CardDescription>{dashboardMessages.balanceTotal}</CardDescription>
          <CardTitle className="truncate text-xl sm:text-2xl">
            {formatCurrency(saldoTotal)}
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
