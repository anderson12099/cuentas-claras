import { AlertTriangle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { HideableAmount } from "@/components/app/hideable-amount";
import { dashboardMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BalanceCardsProps {
  saldoPeriodo: number;
  /** R2.14: sin ingresos el saldo se muestra neutro y sin alerta de saldo bajo. */
  sinIngresos: boolean;
  /** Umbral de "saldo bajo" en COP, de Ajustes (por login, R7.5). */
  umbralSaldoBajo: number;
  /** Ya calculado en la vista `titular_dashboard` (R3) — aquí solo se muestra. */
  deuda: { total: number; deudas: number; moto: number; prestamos: number };
  porCobrar: number;
}

/**
 * "Saldo" = neto del período activo (ingresos − gastos), con el mismo filtro
 * que la tarjeta "Gasto". La alerta de saldo bajo lleva texto e ícono, no
 * solo color (WCAG 1.4.1). "Deuda pendiente" es el estado a hoy, con su
 * desglose para poder comprobar el total (R3.3); "Por cobrar" solo aparece
 * si el titular prestó plata (R3.2).
 */
export function BalanceCards({
  saldoPeriodo,
  sinIngresos,
  umbralSaldoBajo,
  deuda,
  porCobrar,
}: BalanceCardsProps) {
  const saldoBajo = !sinIngresos && saldoPeriodo < umbralSaldoBajo;
  const desglose = (
    [
      ["deudas", deuda.deudas],
      ["moto", deuda.moto],
      ["prestamos", deuda.prestamos],
    ] as const
  ).filter(([, v]) => v > 0);

  return (
    // lg:contents: en escritorio las tarjetas pasan a ser celdas de la fila de
    // indicadores del inicio (page.tsx); en móvil se conserva la rejilla 2×n.
    <div className="grid grid-cols-2 gap-3 lg:contents">
      {/* min-w-0 en cada Card: son ítems de grid; sin esto un monto largo
          desborda la columna en pantallas angostas. */}
      <Card className="min-w-0">
        <CardHeader>
          <CardDescription>{dashboardMessages.saldo}</CardDescription>
          <CardTitle className="truncate text-xl sm:text-2xl">
            <HideableAmount
              amount={saldoPeriodo}
              className={cn(
                sinIngresos
                  ? "text-muted-foreground"
                  : saldoBajo
                    ? "text-destructive"
                    : "text-foreground"
              )}
              hideLabel={dashboardMessages.hideAmount}
              showLabel={dashboardMessages.showAmount}
            />
          </CardTitle>
        </CardHeader>
        {(saldoBajo || sinIngresos) && (
          <CardContent>
            {saldoBajo ? (
              <p className="flex items-start gap-1 text-xs font-medium text-destructive">
                <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                {dashboardMessages.saldoBajo(formatCurrency(umbralSaldoBajo))}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">{dashboardMessages.sinIngresos}</p>
            )}
          </CardContent>
        )}
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardDescription>{dashboardMessages.debtPending}</CardDescription>
          <CardTitle className="truncate text-xl sm:text-2xl">
            {formatCurrency(deuda.total)}
          </CardTitle>
        </CardHeader>
        {desglose.length > 1 && (
          <CardContent>
            <dl className="space-y-0.5 text-xs text-muted-foreground">
              {desglose.map(([key, valor]) => (
                <div key={key} className="flex justify-between gap-2">
                  <dt className="truncate">{dashboardMessages.debtBreakdown[key]}</dt>
                  <dd className="shrink-0 tabular-nums">{formatCurrency(valor)}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        )}
        {desglose.length === 1 && (
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {dashboardMessages.debtBreakdown[desglose[0][0]]}
            </p>
          </CardContent>
        )}
      </Card>

      {porCobrar > 0 && (
        <Card className="col-span-2 min-w-0 lg:col-span-1">
          <CardHeader>
            <CardDescription>{dashboardMessages.porCobrar}</CardDescription>
            <CardTitle className="truncate text-xl">{formatCurrency(porCobrar)}</CardTitle>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
