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

const compactFormatter = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  notation: "compact",
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

/** "$ 1,2 M" — solo para etiquetas de gráficos. */
export function formatCurrencyCompact(value: number): string {
  return compactFormatter.format(value);
}

const monthShortFormatter = new Intl.DateTimeFormat("es-CO", { month: "short" });

/** "2026-09" -> "sept"; enero lleva el año para ubicarse: "ene 26". */
export function formatMonthShort(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  const label = monthShortFormatter.format(new Date(year, month - 1, 1)).replace(".", "");
  return month === 1 ? `${label} ${String(year).slice(2)}` : label;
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

// en-CA da AAAA-MM-DD. Hora de Colombia, no UTC: desde las 7 p. m. en UTC ya es mañana.
const isoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayISO(now: Date = new Date()): string {
  return isoDateFormatter.format(now);
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

export function currentYearISO(): string {
  return todayISO().slice(0, 4);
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
