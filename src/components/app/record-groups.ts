/**
 * Agrupación por mes de cualquier registro (movimiento, abono, pago, gasto de
 * moto, aporte) — docs/09 §6.1.4. Es solo presentación: el subtotal suma los
 * montos ya guardados, con signo desde el bolsillo del titular (− sale,
 * + entra; "neutro" = no mueve plata, p. ej. un cargo de interés). Los
 * anulados nunca suman (R3). Sin imports con alias: lo corre también
 * `record-groups.check.mjs` con Node.
 */
export type RecordDirection = "sale" | "entra" | "neutro";

export interface GroupableRecord {
  fecha: string;
  monto: number;
  direccion: RecordDirection;
  anulado: boolean;
}

export interface RecordMonthGroup<T> {
  monthKey: string;
  items: T[];
  subtotal: number;
}

export function groupRecordsByMonth<T extends GroupableRecord>(
  rows: T[],
  showAnulados: boolean
): RecordMonthGroup<T>[] {
  const groups = new Map<string, RecordMonthGroup<T>>();
  for (const row of rows) {
    if (row.anulado && !showAnulados) continue;
    const monthKey = row.fecha.slice(0, 7);
    let group = groups.get(monthKey);
    if (!group) {
      group = { monthKey, items: [], subtotal: 0 };
      groups.set(monthKey, group);
    }
    group.items.push(row);
    if (!row.anulado && row.direccion !== "neutro") {
      group.subtotal += row.direccion === "entra" ? row.monto : -row.monto;
    }
  }
  return [...groups.values()];
}
