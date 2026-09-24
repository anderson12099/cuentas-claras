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
