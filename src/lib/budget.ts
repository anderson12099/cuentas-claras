/**
 * Presupuesto por porcentajes (docs/05-requisitos-funcionales.md R8).
 * Los % por defecto son 50/20/20/10; desde Ajustes se guardan por login en
 * `user_settings` (0015_ajustes.sql) y se leen con `getUserSettings`
 * (src/lib/settings.ts).
 *
 * El cálculo (presupuestado = ingreso del período × %; gastado = suma de
 * movimientos del período en ese grupo) se hace siempre aquí, desde el server
 * component — nunca en el cliente (regla del saldo en backend). Desde 0014 los
 * aportes de ahorro generan su propio movimiento (categoría "Ahorro", grupo
 * "futuro"), así que "futuro" sale SOLO de `transaction` — ya no se suman
 * aparte los aportes (R2.9: evita el doble conteo).
 */

export const BUDGET_GROUP_KEYS = ["necesidades", "futuro", "metas", "ocio"] as const;
export type GrupoPresupuesto = (typeof BUDGET_GROUP_KEYS)[number];

/** Porcentajes enteros 0-100 que suman 100. */
export type BudgetPercentages = Record<GrupoPresupuesto, number>;

export const DEFAULT_BUDGET_PERCENTAGES: BudgetPercentages = {
  necesidades: 50,
  futuro: 20,
  metas: 20,
  ocio: 10,
};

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
 * `category.grupo_presupuesto` (una categoría sin grupo no aporta a ninguna
 * clave aquí — se excluye antes de llamar esta función).
 */
export function computeBudget(
  ingresoPeriodo: number,
  gastoPorGrupo: Partial<Record<GrupoPresupuesto, number>>,
  percentages: BudgetPercentages = DEFAULT_BUDGET_PERCENTAGES
): BudgetGroupResult[] {
  return BUDGET_GROUP_KEYS.map((key) => {
    const presupuestado = (ingresoPeriodo * percentages[key]) / 100;
    const gastado = gastoPorGrupo[key] ?? 0;
    const porcentajeUsado = presupuestado > 0 ? gastado / presupuestado : 0;
    return { key, presupuestado, gastado, porcentajeUsado, excedido: gastado > presupuestado };
  });
}
