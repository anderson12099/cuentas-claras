/**
 * Reportes de gasto. Funciones puras (sin imports con alias) para poder
 * probarlas con reports.check.mjs. Los totales por mes y categoría los suma la
 * base (`expense_report`, 0020); aquí solo se agrupan y comparan.
 */
export const REPORT_RANGES = ["mes", "mes_pasado", "3m", "6m", "anio", "anio_pasado", "todo"] as const;
export type ReportRange = (typeof REPORT_RANGES)[number];

export interface ReportDbRow {
  mes: string;
  tipo: "gasto" | "ingreso";
  category_id: string | null;
  categoria: string | null;
  total: number | string;
  n: number;
}

export interface RangeDates {
  /** null = desde el primer movimiento. */
  from: string | null;
  /** Exclusivo. */
  to: string | null;
  /** Mismo tramo del período anterior; null si no hay con qué comparar. */
  prev: { from: string; to: string } | null;
}

/** "2026-12" + -1 -> "2026-11". */
export function addMonths(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Día siguiente al mismo día de hace `n` meses (31 mar - 1 mes -> 28 feb -> 1 mar). */
function dayAfterMonthsAgo(today: string, n: number): string {
  const [y, m] = addMonths(today.slice(0, 7), -n).split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const day = Math.min(Number(today.slice(8, 10)), lastDay);
  return new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10);
}

/**
 * `firstDate`: primer gasto registrado. Si el período anterior empieza antes de
 * ese mes no se compara: estaría a medias y haría ver subidas que no existen.
 */
export function rangeDates(range: ReportRange, today: string, firstDate?: string): RangeDates {
  const dates = baseRange(range, today);
  const incompleto = firstDate && dates.prev && dates.prev.from.slice(0, 7) < firstDate.slice(0, 7);
  return incompleto ? { ...dates, prev: null } : dates;
}

function baseRange(range: ReportRange, today: string): RangeDates {
  const cur = today.slice(0, 7);
  const year = today.slice(0, 4);
  // Incluso en "todo" se corta al cierre del mes en curso, como en los demás.
  if (range === "todo") return { from: null, to: `${addMonths(cur, 1)}-01`, prev: null };

  const closed = (start: string, months: number): RangeDates => ({
    from: `${start}-01`,
    to: `${addMonths(start, months)}-01`,
    prev: { from: `${addMonths(start, -months)}-01`, to: `${start}-01` },
  });
  if (range === "mes_pasado") return closed(addMonths(cur, -1), 1);
  if (range === "anio_pasado") return closed(`${Number(year) - 1}-01`, 12);

  // En curso: se compara contra el mismo tramo de días, no contra meses completos.
  const months = range === "mes" ? 1 : range === "3m" ? 3 : range === "6m" ? 6 : 12;
  const start = range === "anio" ? `${year}-01` : addMonths(cur, 1 - months);
  return {
    from: `${start}-01`,
    to: `${addMonths(cur, 1)}-01`,
    prev: { from: `${addMonths(start, -months)}-01`, to: dayAfterMonthsAgo(today, months) },
  };
}

export interface CategoryTotal {
  id: string | null;
  nombre: string;
  total: number;
  /** Fracción del gasto total, 0-1. */
  share: number;
  prev: number;
}

export interface Report {
  gasto: number;
  ingreso: number;
  movimientos: number;
  prevGasto: number;
  /** Todos los meses del rango, también los que quedaron en 0. */
  meses: { mes: string; gasto: number }[];
  categorias: CategoryTotal[];
  /** Promedio de los meses ya cerrados; null si no hay ninguno. */
  promedioMensual: number | null;
}

export const SIN_CATEGORIA = "Sin categoría";

export function buildReport(
  rows: ReportDbRow[],
  prevRows: ReportDbRow[],
  range: RangeDates,
  currentMonth: string
): Report {
  const sum = (rs: ReportDbRow[], tipo: string) =>
    rs.reduce((s, r) => (r.tipo === tipo ? s + Number(r.total) : s), 0);
  const gastos = rows.filter((r) => r.tipo === "gasto");
  const gasto = sum(rows, "gasto");

  const byMonth = new Map<string, number>();
  for (const r of gastos) byMonth.set(r.mes, (byMonth.get(r.mes) ?? 0) + Number(r.total));

  const meses: Report["meses"] = [];
  const first = range.from?.slice(0, 7) ?? [...byMonth.keys()].sort()[0] ?? currentMonth;
  const end = range.to?.slice(0, 7) ?? addMonths(currentMonth, 1);
  for (let m = first; m < end; m = addMonths(m, 1)) meses.push({ mes: m, gasto: byMonth.get(m) ?? 0 });

  const prevByCat = new Map<string | null, number>();
  for (const r of prevRows) {
    if (r.tipo === "gasto")
      prevByCat.set(r.category_id, (prevByCat.get(r.category_id) ?? 0) + Number(r.total));
  }
  const cats = new Map<string | null, CategoryTotal>();
  for (const r of gastos) {
    const c = cats.get(r.category_id) ?? {
      id: r.category_id,
      nombre: r.categoria ?? SIN_CATEGORIA,
      total: 0,
      share: 0,
      prev: prevByCat.get(r.category_id) ?? 0,
    };
    c.total += Number(r.total);
    cats.set(r.category_id, c);
  }
  const categorias = [...cats.values()].sort((a, b) => b.total - a.total);
  for (const c of categorias) c.share = gasto > 0 ? c.total / gasto : 0;

  // Solo meses cerrados y desde el primero con gasto: ni el mes a medias ni los
  // meses anteriores a empezar a usar la app deben bajar el promedio.
  const primero = meses.findIndex((m) => m.gasto > 0);
  const cerrados = primero === -1 ? [] : meses.slice(primero).filter((m) => m.mes < currentMonth);

  return {
    gasto,
    ingreso: sum(rows, "ingreso"),
    movimientos: gastos.reduce((s, r) => s + Number(r.n), 0),
    prevGasto: sum(prevRows, "gasto"),
    meses,
    categorias,
    promedioMensual: cerrados.length
      ? cerrados.reduce((s, m) => s + m.gasto, 0) / cerrados.length
      : null,
  };
}

/**
 * Color fijo por categoría: las 8 con más gasto histórico, sin importar el
 * período que se mire, para que "Moto" no cambie de color al cambiar el filtro.
 */
export function categorySlots(allRows: ReportDbRow[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const r of allRows) {
    if (r.tipo === "gasto" && r.category_id)
      totals.set(r.category_id, (totals.get(r.category_id) ?? 0) + Number(r.total));
  }
  return new Map(
    [...totals]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([id], i) => [id, i + 1])
  );
}

/** Curva suave que pasa por los puntos sin inventar picos ni bajar de ellos (cúbica monótona). */
export function smoothPath(p: { x: number; y: number }[]): string {
  const n = p.length;
  if (n === 0) return "";
  const slope = p.slice(1).map((b, i) => (b.y - p[i].y) / (b.x - p[i].x));
  const tangent = p.map((_, i) => {
    if (i === 0) return slope[0] ?? 0;
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1];
    const b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1].x - p[i].x) / 3;
    d += ` C${p[i].x + h},${p[i].y + tangent[i] * h} ${p[i + 1].x - h},${p[i + 1].y - tangent[i + 1] * h} ${p[i + 1].x},${p[i + 1].y}`;
  }
  return d;
}

/** Variación en %, o null si antes no había gasto. */
export function pctChange(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}

/** Hallazgos: reglas fijas sobre los totales, sin IA y sin recomendar qué hacer. */
export function buildInsights(r: Report, money: (n: number) => string): string[] {
  const out: string[] = [];
  if (r.gasto <= 0) return out;

  if (r.prevGasto > 0) {
    const known = r.categorias.filter((c) => c.id !== null);
    const porCambio = [...known].sort((a, b) => b.total - b.prev - (a.total - a.prev));
    const up = porCambio[0];
    if (up && up.total > up.prev) {
      const pct = pctChange(up.total, up.prev);
      out.push(
        pct === null
          ? `${up.nombre} es gasto nuevo: ${money(up.total)} que no tenías en el período anterior.`
          : `${up.nombre} es lo que más subió: ${money(up.total - up.prev)} más que en el período anterior (+${pct}%).`
      );
    }
    const down = porCambio.at(-1);
    if (down && down.total < down.prev) {
      out.push(
        `${down.nombre} es lo que más bajó: ${money(down.prev - down.total)} menos (${pctChange(down.total, down.prev)}%).`
      );
    }
  }

  if (r.categorias.length > 3) {
    const top = r.categorias.slice(0, 3);
    const share = Math.round(top.reduce((s, c) => s + c.share, 0) * 100);
    out.push(`${top[0].nombre}, ${top[1].nombre} y ${top[2].nombre} suman el ${share}% de tu gasto.`);
  }

  const sin = r.categorias.find((c) => c.id === null);
  if (sin && sin.share >= 0.05) {
    out.push(
      `${money(sin.total)} (${Math.round(sin.share * 100)}%) no tiene categoría. Si la asignas en Movimientos, este reporte será más preciso.`
    );
  }
  return out;
}
