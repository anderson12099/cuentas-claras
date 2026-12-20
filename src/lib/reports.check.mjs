// node --experimental-strip-types src/lib/reports.check.mjs
import assert from "node:assert/strict";
import { rangeDates, buildReport, buildInsights, pctChange, categorySlots, smoothPath } from "./reports.ts";

assert.deepEqual(rangeDates("mes", "2026-12-19"), { from: "2026-12-01", to: "2027-01-01", prev: { from: "2026-11-01", to: "2026-11-20" } });
assert.deepEqual(rangeDates("mes", "2027-03-31").prev, { from: "2027-02-01", to: "2027-03-01" });
assert.deepEqual(rangeDates("6m", "2026-12-19").prev, { from: "2026-01-01", to: "2026-06-20" });
assert.deepEqual(rangeDates("anio", "2026-12-19").prev, { from: "2025-01-01", to: "2025-12-20" });
assert.deepEqual(rangeDates("mes_pasado", "2027-01-05"), { from: "2026-12-01", to: "2027-01-01", prev: { from: "2026-11-01", to: "2026-12-01" } });

assert.equal(rangeDates("3m", "2026-12-19", "2026-08-15").prev, null); // período anterior a medias
assert.ok(rangeDates("3m", "2026-12-19", "2026-07-30").prev);

const g = (mes, category_id, categoria, total, tipo = "gasto") => ({ mes, tipo, category_id, categoria, total, n: 1 });
const rows = [
  g("2026-11", "a", "Mercado", "300"),
  g("2026-12", "a", "Mercado", 100),
  g("2026-12", "b", "Moto", 200),
  g("2026-12", null, null, 400),
  g("2026-12", "z", "Salario", 5000, "ingreso"),
];
const range = rangeDates("3m", "2026-12-19");
const r = buildReport(rows, [g("2026-08", "a", "Mercado", 100), g("2026-08", "b", "Moto", 500)], range, "2026-12");
assert.equal(r.gasto, 1000);
assert.equal(r.ingreso, 5000);
assert.equal(r.prevGasto, 600);
assert.deepEqual(r.meses, [{ mes: "2026-10", gasto: 0 }, { mes: "2026-11", gasto: 300 }, { mes: "2026-12", gasto: 700 }]);
assert.equal(r.promedioMensual, 300); // ni octubre vacío ni diciembre a medias
assert.equal(r.categorias.reduce((s, c) => s + c.share, 0), 1);
const ins = buildInsights(r, String);
assert.ok(ins[0].startsWith("Mercado") && ins[0].includes("+300%"), ins[0]);
assert.ok(ins[1].startsWith("Moto") && ins[1].includes("-60%"), ins[1]);
assert.ok(ins.at(-1).includes("40%"));
assert.equal(pctChange(5, 0), null);
assert.deepEqual(buildInsights(buildReport([], [], range, "2026-12"), String), []);
assert.deepEqual([...categorySlots(rows)], [["a", 1], ["b", 2]]); // ni ingresos ni sin categoría
// la curva no se sale del rango de los datos (los puntos de control tampoco)
const ys = smoothPath([0, 90, 88, 10, 10].map((y, x) => ({ x, y }))).match(/,[-\d.e]+/g).map((v) => Number(v.slice(1)));
assert.ok(Math.min(...ys) >= 0 && Math.max(...ys) <= 90, String(ys));
console.log("reports: ok");
