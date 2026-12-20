/**
 * Analítica de gasto para decidir: reglas fijas sobre los movimientos ya
 * guardados. Sin IA (cada cifra se puede explicar) y sin recomendar qué hacer.
 * Funciones puras, sin imports con alias: las prueba analytics.check.mjs.
 */
export interface Gasto {
  id: string;
  monto: number;
  fecha: string;
  descripcion: string | null;
  categoryId?: string | null;
  categoryName: string | null;
  /** Generado por un pago de moto, deuda, préstamo o aporte. */
  origenTipo?: string | null;
}

/** Compra pequeña: hasta este valor. SUPUESTO, en COP. */
export const SMALL_MAX = 20_000;
/** Inusual: desde 2,5 veces lo habitual de su categoría y al menos $50.000. */
const UNUSUAL_TIMES = 2.5;
const UNUSUAL_MIN = 50_000;
const UNUSUAL_SAMPLE = 4;

const sumOf = (rows: Gasto[]) => rows.reduce((s, r) => s + r.monto, 0);
const dayOf = (r: Gasto) => Number(r.fecha.slice(8, 10));
const manual = (r: Gasto) => !r.origenTipo;

export function daysInMonth(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/**
 * Meses ya cerrados que sirven de referencia. El primer mes con registros se
 * descarta si empezó a medias (después del día 5) y hay otros para usar.
 */
export function closedMonths(rows: Gasto[], today: string): string[] {
  const cur = today.slice(0, 7);
  const meses = [...new Set(rows.map((r) => r.fecha.slice(0, 7)))].filter((m) => m < cur).sort();
  if (meses.length > 1) {
    const inicio = rows.reduce((min, r) => (r.fecha < min ? r.fecha : min), today);
    if (inicio.slice(0, 7) === meses[0] && Number(inicio.slice(8, 10)) > 5) return meses.slice(1);
  }
  return meses;
}

export interface MonthPace {
  dia: number;
  dias: number;
  llevas: number;
  /** Acumulado real por día, de 1 a hoy. */
  real: number[];
  /** Acumulado promedio de los meses cerrados, de 1 al último día. */
  tipico: number[];
  mesesBase: number;
  /** Cierre estimado: lo que llevas + lo que sueles gastar de hoy al fin de mes. */
  cierre: number;
  min: number;
  max: number;
}

/** null si todavía no hay un mes cerrado con qué comparar. */
export function monthPace(rows: Gasto[], today: string): MonthPace | null {
  const cur = today.slice(0, 7);
  const dia = Number(today.slice(8, 10));
  const dias = daysInMonth(cur);
  const cerrados = closedMonths(rows, today);
  if (cerrados.length === 0) return null;

  const acumulado = (mes: Gasto[]) =>
    Array.from({ length: dias }, (_, i) =>
      // El último día recoge todo el mes: un 31 cuenta aunque este mes tenga 30.
      i === dias - 1 ? sumOf(mes) : sumOf(mes.filter((r) => dayOf(r) <= i + 1))
    );
  const curvas = cerrados.map((m) => acumulado(rows.filter((r) => r.fecha.startsWith(m))));
  const tipico = curvas[0].map((_, i) => curvas.reduce((s, c) => s + c[i], 0) / curvas.length);

  const delMes = rows.filter((r) => r.fecha.startsWith(cur));
  const real = acumulado(delMes.filter((r) => r.fecha <= today)).slice(0, dia);
  const llevas = real[dia - 1];
  const yaAnotado = sumOf(delMes) - llevas; // gastos con fecha futura, ya registrados
  const restos = curvas.map((c) => Math.max(yaAnotado, c[dias - 1] - c[dia - 1]));

  return {
    dia,
    dias,
    llevas,
    real,
    tipico,
    mesesBase: cerrados.length,
    cierre: llevas + restos.reduce((a, b) => a + b, 0) / restos.length,
    min: llevas + Math.min(...restos),
    max: llevas + Math.max(...restos),
  };
}

export interface SimCategory {
  id: string;
  nombre: string;
  /** Promedio mensual en los meses cerrados. */
  mensual: number;
}

/**
 * Categorías que se pueden recortar, con su promedio mensual. Fuera las del
 * sistema (moto, deudas, ahorro): son compromisos, no consumo.
 */
export function simCategories(rows: Gasto[], today: string, sistema: Set<string>): SimCategory[] {
  const cerrados = closedMonths(rows, today);
  const meses = cerrados.length ? cerrados : [today.slice(0, 7)];
  const porId = new Map<string, SimCategory>();
  for (const r of rows) {
    if (!r.categoryId || sistema.has(r.categoryId) || !meses.includes(r.fecha.slice(0, 7))) continue;
    const c = porId.get(r.categoryId) ?? { id: r.categoryId, nombre: r.categoryName ?? "", mensual: 0 };
    c.mensual += r.monto / meses.length;
    porId.set(r.categoryId, c);
  }
  return [...porId.values()].sort((a, b) => b.mensual - a.mensual).slice(0, 5);
}

export interface Unusual {
  gasto: Gasto;
  habitual: number;
  veces: number;
}

/**
 * Gastos de `rows` muy por encima de lo habitual (mediana) en `history`. Se
 * compara con los de su misma descripción si hay al menos 2 (la salida de cada
 * viernes no es rara por costar más que un tinto); si no, con su categoría.
 */
export function unusualExpenses(rows: Gasto[], history: Gasto[]): Unusual[] {
  const porCategoria = new Map<string, Gasto[]>();
  for (const h of history) {
    if (!h.categoryId || !manual(h)) continue;
    porCategoria.set(h.categoryId, [...(porCategoria.get(h.categoryId) ?? []), h]);
  }
  const out: Unusual[] = [];
  for (const g of rows) {
    if (!g.categoryId || !manual(g) || g.monto < UNUSUAL_MIN) continue;
    const otros = (porCategoria.get(g.categoryId) ?? []).filter((h) => h.id !== g.id);
    const key = g.descripcion ? expenseKey(g.descripcion) : "";
    const iguales = key ? otros.filter((h) => h.descripcion && expenseKey(h.descripcion) === key) : [];
    const base = iguales.length >= 2 ? iguales : otros;
    if (base === otros && otros.length < UNUSUAL_SAMPLE) continue;
    const habitual = median(base.map((h) => h.monto));
    if (habitual > 0 && g.monto >= habitual * UNUSUAL_TIMES)
      out.push({ gasto: g, habitual, veces: g.monto / habitual });
  }
  return out.sort((a, b) => b.gasto.monto - a.gasto.monto);
}

export interface SmallPurchases {
  cantidad: number;
  total: number;
  share: number;
}

export function smallPurchases(rows: Gasto[]): SmallPurchases {
  const chicos = rows.filter((r) => manual(r) && r.monto <= SMALL_MAX);
  const total = sumOf(chicos);
  const todo = sumOf(rows);
  return { cantidad: chicos.length, total, share: todo > 0 ? total / todo : 0 };
}

const MESES =
  /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|jun|jul|ago|sept?|oct|nov|dic)\b/g;

/** "Netflix Nov 2026" y "netflix diciembre" → "netflix". */
export function expenseKey(descripcion: string): string {
  return descripcion
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(MESES, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface Recurring {
  nombre: string;
  /** Gasto promedio en los meses en que aparece. */
  mensual: number;
  meses: number;
}

/**
 * Misma descripción en 3 meses o más, o en 2 con un valor casi igual (±10%).
 * Solo cuenta si sigue vivo: apareció este mes o el anterior.
 */
export function recurringExpenses(rows: Gasto[], today: string): Recurring[] {
  const grupos = new Map<string, Gasto[]>();
  for (const r of rows) {
    const key = manual(r) && r.descripcion ? expenseKey(r.descripcion) : "";
    if (key) grupos.set(key, [...(grupos.get(key) ?? []), r]);
  }
  const [y, m] = today.split("-").map(Number);
  const anterior = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const out: Recurring[] = [];
  for (const g of grupos.values()) {
    const porMes = new Map<string, number>();
    for (const r of g) porMes.set(r.fecha.slice(0, 7), (porMes.get(r.fecha.slice(0, 7)) ?? 0) + r.monto);
    const totales = [...porMes.values()];
    const parejo = Math.max(...totales) <= Math.min(...totales) * 1.1;
    const vivo = [...porMes.keys()].some((k) => k >= anterior);
    if (!vivo || porMes.size < 2 || (porMes.size === 2 && !parejo)) continue;
    const ultimo = g.reduce((a, b) => (b.fecha > a.fecha ? b : a));
    out.push({
      nombre: ultimo.descripcion!.trim(),
      mensual: totales.reduce((a, b) => a + b, 0) / totales.length,
      meses: porMes.size,
    });
  }
  return out.sort((a, b) => b.mensual - a.mensual);
}

/** Gasto promedio por día de la semana (0 = lunes), contando también los días sin gasto. */
export function weekdayAverages(rows: Gasto[], today: string): number[] | null {
  const usados = rows.filter((r) => manual(r) && r.fecha <= today);
  if (usados.length === 0) return null;
  const desde = usados.reduce((min, r) => (r.fecha < min ? r.fecha : min), today);
  const ini = Date.parse(desde);
  const n = Math.round((Date.parse(today) - ini) / 86_400_000) + 1;
  if (n < 28) return null; // menos de 4 semanas no es un patrón
  const weekday = (t: number) => (new Date(t).getUTCDay() + 6) % 7;
  const veces = Array(7).fill(0);
  for (let i = 0; i < n; i++) veces[weekday(ini + i * 86_400_000)]++;
  const total = Array(7).fill(0);
  for (const r of usados) total[weekday(Date.parse(r.fecha))] += r.monto;
  return total.map((t, i) => t / veces[i]);
}

export interface CalendarDay {
  fecha: string;
  total: number;
  /** 0 = sin gasto; 1-4 = intensidad, por cuartiles de los días con gasto. */
  nivel: 0 | 1 | 2 | 3 | 4;
}

/** Días del mes y casillas vacías antes del día 1 (semana desde el lunes). */
export function spendCalendar(rows: Gasto[], ym: string): { offset: number; days: CalendarDay[] } {
  const total = new Map<string, number>();
  for (const r of rows) total.set(r.fecha, (total.get(r.fecha) ?? 0) + r.monto);
  const days = Array.from({ length: daysInMonth(ym) }, (_, i) => {
    const fecha = `${ym}-${String(i + 1).padStart(2, "0")}`;
    return { fecha, total: total.get(fecha) ?? 0 };
  });
  const conGasto = days.map((d) => d.total).filter((t) => t > 0);
  const nivel = (t: number) =>
    t <= 0 ? 0 : Math.ceil((conGasto.filter((x) => x <= t).length / conGasto.length) * 4);
  return {
    offset: (new Date(`${ym}-01T00:00:00Z`).getUTCDay() + 6) % 7,
    days: days.map((d) => ({ ...d, nivel: nivel(d.total) as CalendarDay["nivel"] })),
  };
}
