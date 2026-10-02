/**
 * Formateadores compartidos — moneda (COP única, docs/00-plan-trabajo.md §3.2)
 * y fecha. Único lugar donde se define el formato, para no repetir
 * `Intl.NumberFormat` con configuraciones ligeramente distintas por pantalla.
 */

const currencyFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

const dateFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(`${value}T00:00:00`) : value;
  return dateFormatter.format(date);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonthISO(): string {
  return new Date().toISOString().slice(0, 7);
}

export function currentYearISO(): string {
  return new Date().toISOString().slice(0, 4);
}

const monthLabelFormatter = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric" });

/** "2026-09" -> "Septiembre 2026". */
export function formatMonthLabel(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  const label = monthLabelFormatter.format(new Date(year, month - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** "2026-09" -> "2026-10" (para construir un rango [inicio, fin) sin tocar zonas horarias). */
export function nextMonthISO(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  const next = new Date(Date.UTC(year, month, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}
