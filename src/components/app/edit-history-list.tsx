import { formatDate } from "@/lib/format";
import type { EditLogRow } from "@/lib/audit-log";

/**
 * Lista de solo lectura del historial de ediciones de una entidad (deuda,
 * moto) — lee `audit_log`, que `updateDebt`/`updateMotorcycle` llenan con un
 * registro por cada campo que cambió (nunca "editar y listo" sin rastro,
 * regla 17 de CLAUDE.md). Compartido entre Deudas y Moto para no duplicar el
 * mismo markup dos veces.
 */
export function EditHistoryList({
  edits,
  fieldLabels,
  title,
  empty,
  formatValue = (_campo, valor) => valor,
}: {
  edits: EditLogRow[];
  fieldLabels: Record<string, string>;
  title: string;
  empty: string;
  /** Traduce valores crudos (p. ej. ids de categoría) a algo legible. */
  formatValue?: (campo: string, valor: string | null) => string | null;
}) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold text-foreground">{title}</h2>
      {edits.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {edits.map((e) => (
            <li key={e.id} className="py-3">
              <p className="text-sm font-medium text-foreground">
                {fieldLabels[e.campo] ?? e.campo}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {formatValue(e.campo, e.valor_anterior) ?? "—"} → {formatValue(e.campo, e.valor_nuevo) ?? "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatDate(e.changed_at.slice(0, 10))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
