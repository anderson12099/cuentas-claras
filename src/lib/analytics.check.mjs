// node --experimental-strip-types src/lib/analytics.check.mjs
import assert from "node:assert/strict";
import * as a from "./analytics.ts";

let n = 0;
const g = (fecha, monto, o = {}) => ({ id: String(n++), fecha, monto, descripcion: null, categoryId: "m", categoryName: "Mercado", ...o });
const hoy = "2026-12-19";

// Ritmo: noviembre gastó 100 el día 5 y 300 el 30; diciembre lleva 150.
const rows = [g("2026-11-01", 100), g("2026-11-30", 300), g("2026-12-10", 150)];
const p = a.monthPace(rows, hoy);
assert.equal(p.llevas, 150);
assert.equal(p.real.length, 19);
assert.equal(p.tipico[18], 100);
assert.equal(p.tipico[30], 400); // el 30 de noviembre cae dentro de los 31 de diciembre
assert.equal(p.cierre, 450);
assert.deepEqual([p.min, p.max], [450, 450]);
// Un gasto ya anotado con fecha futura no se suma dos veces.
assert.equal(a.monthPace([...rows, g("2026-12-28", 200)], hoy).cierre, 450);
assert.equal(a.monthPace([...rows, g("2026-12-28", 900)], hoy).cierre, 1050);
assert.equal(a.monthPace([g("2026-12-10", 5)], hoy), null);
// Día 31 en un mes de 28: entra en el último día.
assert.equal(a.monthPace([g("2027-01-31", 70), g("2027-02-01", 1)], "2027-02-10").cierre, 71);
// Primer mes a medias fuera si hay otro.
assert.deepEqual(a.closedMonths([g("2026-10-14", 1), g("2026-11-02", 1)], hoy), ["2026-11"]);
assert.deepEqual(a.closedMonths([g("2026-11-14", 1)], hoy), ["2026-11"]);

// Simulador: promedio por mes cerrado, sin categorías del sistema.
const sim = a.simCategories([...rows, g("2026-11-03", 999, { categoryId: "s" })], hoy, new Set(["s"]));
assert.deepEqual(sim, [{ id: "m", nombre: "Mercado", mensual: 400 }]);

// Inusuales: hace falta historia, y no se compara consigo mismo.
const hist = [40, 50, 60, 50].map((k) => g("2026-11-10", k * 1000));
const raro = g("2026-12-01", 200_000);
assert.equal(a.unusualExpenses([raro], [...hist, raro])[0].veces, 4);
assert.equal(a.unusualExpenses([raro], hist.slice(0, 3)).length, 0);
assert.equal(a.unusualExpenses([{ ...raro, origenTipo: "debt_payment" }], hist).length, 0);

const salida = (m) => g("2026-12-04", m, { descripcion: "Salida" });
assert.equal(a.unusualExpenses([salida(180_000)], [...hist, salida(170_000), salida(190_000)]).length, 0);

assert.deepEqual(a.smallPurchases([g("2026-12-01", 20_000), g("2026-12-01", 60_000)]), { cantidad: 1, total: 20_000, share: 0.25 });

// Repetidos
assert.equal(a.expenseKey("Arriendo Noviembre 2026"), a.expenseKey("arriendo, diciembre"));
assert.equal(a.expenseKey("Mercado"), "mercado"); // no confunde "mar" con un mes
const d = (f, m, descripcion) => g(f, m, { descripcion });
const rec = a.recurringExpenses([d("2026-11-01", 100, "Netflix nov"), d("2026-12-01", 105, "netflix"), d("2026-11-02", 100, "Ropa"), d("2026-12-02", 500, "ropa"), d("2026-08-01", 9, "gym"), d("2026-09-01", 9, "gym")], hoy);
assert.deepEqual(rec.map((r) => [r.nombre, r.mensual]), [["netflix", 102.5]]);

// Día de la semana: 2026-11-16 fue lunes; 5 lunes hasta el 19 de diciembre.
const w = a.weekdayAverages([g("2026-11-16", 500)], hoy);
assert.deepEqual(w, [100, 0, 0, 0, 0, 0, 0]);
assert.equal(a.weekdayAverages([g("2026-12-10", 500)], hoy), null);

const cal = a.spendCalendar(rows.filter((r) => r.fecha.startsWith("2026-12")), "2026-12");
assert.equal(cal.offset, 1); // 1 dic 2026 = martes
assert.equal(cal.days.length, 31);
assert.deepEqual([cal.days[9].nivel, cal.days[0].nivel], [4, 0]);
console.log("analytics: ok");
