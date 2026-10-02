/**
 * Módulo de presupuesto por porcentajes (docs/05-requisitos-funcionales.md,
 * sección agregada 2026-10-02). Modelo 50/20/20/10 fijo por ahora —
 * RECOMENDACIÓN pendiente: si más adelante se vuelve editable por titular,
 * este archivo deja de ser la única fuente del % y pasa a ser solo el
 * default al crear un titular nuevo.
 *
 * El cálculo (presupuestado = ingreso del período × %; gastado = suma de
 * movimientos/aportes del período en ese grupo) se hace siempre aquí, desde
 * el server component — nunca en el cliente (regla del saldo en backend).
 */

export type GrupoPresupuesto = "necesidades" | "futuro" | "metas" | "ocio";

export const BUDGET_GROUPS: { key: GrupoPresupuesto; pct: number }[] = [
  { key: "necesidades", pct: 0.5 },
  { key: "futuro", pct: 0.2 },
  { key: "metas", pct: 0.2 },
  { key: "ocio", pct: 0.1 },
];

export interface BudgetGroupResult {
  key: GrupoPresupuesto;
  presupuestado: number;
  gastado: number;
  /** gastado / presupuestado, sin tope — puede superar 1 si se excedió. */
  porcentajeUsado: number;
  excedido: boolean;
}

/**
 * `gastoPorGrupo`: suma de gastos del período, agrupados por
 * `category.grupo_presupuesto` (una categoría sin grupo no aporta a
 * ninguna clave aquí — se excluye antes de llamar esta función).
 * `futuroAdicional`: aportes netos del período al módulo de Ahorros
 * (`savings_contribution`), que cuentan como "gastado" del grupo "futuro"
 * en vez de un gasto de categoría — es la misma plata, una sola fuente de
 * verdad (ver sección del módulo en 05-requisitos-funcionales.md).
 */
export function computeBudget(
  ingresoPeriodo: number,
  gastoPorGrupo: Partial<Record<GrupoPresupuesto, number>>,
  futuroAdicional: number
): BudgetGroupResult[] {
  return BUDGET_GROUPS.map(({ key, pct }) => {
    const presupuestado = ingresoPeriodo * pct;
    const base = gastoPorGrupo[key] ?? 0;
    const gastado = key === "futuro" ? base + futuroAdicional : base;
    const porcentajeUsado = presupuestado > 0 ? gastado / presupuestado : 0;
    return {
      key,
      presupuestado,
      gastado,
      porcentajeUsado,
      excedido: gastado > presupuestado,
    };
  });
}
