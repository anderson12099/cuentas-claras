import { AlertTriangle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { dashboardMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Tarjeta "Gasto del período" (el selector de período vive en el encabezado
 * del inicio, común a Saldo y Gasto — M8). El monto llega
 * ya calculado por page.tsx; aquí solo se muestra.
 *
 * Alertas (compara con el ingreso del MISMO período; la meta de ahorro sale
 * de Ajustes, R7.5 — cálculo informativo, no asesoría financiera):
 *   - gasto > ingreso                     -> "gastando más de lo que ingresa"
 *   - gasto > (100 − meta)% del ingreso    -> "sin margen de ahorro"
 * Sin ingresos no hay base de comparación: sin alerta (R2.14), y la tarjeta
 * pasa a ser el dato principal del inicio (`principal`).
 */
export function GastoPeriodCard({
  gasto,
  ingreso,
  metaAhorroPct,
  principal = false,
}: {
  gasto: number;
  ingreso: number;
  metaAhorroPct: number;
  principal?: boolean;
}) {
  let alerta: { text: string; className: string } | null = null;
  if (ingreso > 0) {
    if (gasto > ingreso) {
      alerta = { text: dashboardMessages.gastoAlerta.sobreIngreso, className: "text-destructive" };
    } else if (gasto > ingreso * (1 - metaAhorroPct / 100)) {
      alerta = {
        text: dashboardMessages.gastoAlerta.sinMargenAhorro(metaAhorroPct),
        // Pastilla en vez de texto ámbar sobre blanco (2,03:1, A3).
        className: "rounded-md bg-warning/15 px-2 py-1 text-warning-text",
      };
    }
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardDescription>{dashboardMessages.gasto}</CardDescription>
        <CardTitle
          className={cn(
            "truncate",
            principal ? "text-3xl" : "text-xl sm:text-2xl",
            gasto > ingreso && ingreso > 0 ? "text-destructive" : "text-foreground"
          )}
        >
          {formatCurrency(gasto)}
        </CardTitle>
      </CardHeader>
      {alerta && (
        <p className={cn("mx-4 mb-3 flex items-start gap-1 text-xs font-medium", alerta.className)}>
          <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {alerta.text}
        </p>
      )}
    </Card>
  );
}
