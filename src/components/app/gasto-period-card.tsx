import { Card, CardHeader, CardTitle, CardDescription, CardAction } from "@/components/ui/card";
import { PeriodFilterDialog } from "@/components/app/period-filter-dialog";
import { dashboardMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Meta de ahorro (pedido del usuario, 2026-10-02): "no podemos gastar más de
 * lo que se gana y debemos ahorrar un porcentaje" — 15% es la cifra que dio
 * el usuario (RECOMENDACIÓN/SUPUESTO: no viene de un dato configurable por
 * titular, es un valor fijo por ahora; si más adelante se quiere ajustable
 * por persona habría que llevarlo a una columna de `titular` o `account`).
 * No es asesoría financiera personalizada — es una regla simple y visible
 * (umbral fijo), igual que el umbral de "Saldo" bajo (regla 16 de CLAUDE.md).
 */
const META_AHORRO_PORCENTAJE = 0.15;

/**
 * Tarjeta de "Gasto" con el filtro de período embebido en su propio
 * encabezado — el monto ya viene calculado por page.tsx según el período
 * activo (mes puntual o año completo); esta tarjeta nunca decide ni
 * recalcula el total, solo lo muestra.
 *
 * Alerta de color (pedido del usuario): compara el gasto del período contra
 * el ingreso del MISMO período (no contra un presupuesto aparte, que no
 * existe todavía en el modelo de datos):
 *   - gasto > ingreso            -> rojo, "gastando más de lo que ingresa"
 *   - gasto > 85% del ingreso    -> ámbar, "sin margen para el 15% de ahorro"
 *   - en el resto de los casos   -> color normal
 * Sin ingreso registrado en el período no hay base de comparación (no se
 * muestra alerta) — evita una división por cero y una alerta roja falsa
 * para alguien que simplemente no ha registrado ingresos todavía.
 */
export function GastoPeriodCard({
  gasto,
  ingreso,
  mode,
  mes,
  anio,
}: {
  gasto: number;
  ingreso: number;
  mode: "mes" | "anio";
  mes: string;
  anio: string;
}) {
  let colorClass = "text-foreground";
  let alerta: string | null = null;

  if (ingreso > 0) {
    if (gasto > ingreso) {
      colorClass = "text-destructive";
      alerta = dashboardMessages.gastoAlerta.sobreIngreso;
    } else if (gasto > ingreso * (1 - META_AHORRO_PORCENTAJE)) {
      colorClass = "text-warning";
      alerta = dashboardMessages.gastoAlerta.sinMargenAhorro;
    }
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardDescription>{dashboardMessages.gasto}</CardDescription>
        <CardAction>
          <PeriodFilterDialog mode={mode} mes={mes} anio={anio} />
        </CardAction>
        <CardTitle className={cn("truncate text-xl sm:text-2xl", colorClass)}>
          {formatCurrency(gasto)}
        </CardTitle>
      </CardHeader>
      {alerta && <p className={cn("px-4 pb-3 text-xs", colorClass)}>{alerta}</p>}
    </Card>
  );
}
