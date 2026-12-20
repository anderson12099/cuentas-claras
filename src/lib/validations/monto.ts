/**
 * Convierte un monto escrito por el usuario (es-CO) o prellenado desde la base
 * a número, conservando centavos. Antes cada validador hacía
 * `replace(/[^\d]/g, "")`, que convertía "2776356.45" en 277635645 (×100).
 *
 * - El último separador es decimal si lo siguen 1-2 dígitos ("2.776.356,45",
 *   "2776356.45", "1,99") o si el entero es 0 ("0.015").
 * - En otro caso todos son de miles ("50.000", "50,000", "2500.000").
 */
export function parseMonto(val: string): number {
  const s = val.replace(/[^\d.,]/g, "");
  const m = /^(.*)[.,](\d{1,2})$/.exec(s) ?? /^(0?)[.,](\d+)$/.exec(s);
  if (!m) return Number(s.replace(/[.,]/g, ""));
  return Number(`${m[1].replace(/[.,]/g, "")}.${m[2]}`);
}

/**
 * Formatea lo que se está escribiendo en un campo de plata: solo dígitos,
 * puntos de miles y una coma decimal ("1234567,5" -> "1.234.567,5"). El punto
 * escrito se ignora: aquí siempre es separador de miles.
 */
export function formatMontoInput(raw: string): string {
  const [int, ...dec] = raw.replace(/[^\d,]/g, "").split(",");
  // 12 enteros: tope de numeric(14,2) en la base.
  const miles = int.replace(/^0+(?=\d)/, "").slice(0, 12).replace(/\B(?=(\d{3})+$)/g, ".");
  return dec.length ? `${miles || "0"},${dec.join("").slice(0, 2)}` : miles;
}

/** Número de la base -> texto del campo: 2776356.45 -> "2.776.356,45". */
export function montoToInput(value: number | null | undefined): string {
  if (value == null) return "";
  return formatMontoInput(String(Math.round(value * 100) / 100).replace(".", ","));
}
