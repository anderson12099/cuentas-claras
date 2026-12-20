// Self-check de la agrupación por mes de RecordList (sin framework de tests).
// Correr: node --experimental-strip-types src/components/app/record-groups.check.mjs
import assert from "node:assert/strict";
import { groupRecordsByMonth } from "./record-groups.ts";

const rows = [
  { id: "a", fecha: "2026-12-15", monto: 100, direccion: "sale", anulado: false },
  { id: "b", fecha: "2026-11-02", monto: 50, direccion: "entra", anulado: false },
  { id: "c", fecha: "2026-12-01", monto: 30, direccion: "entra", anulado: false },
  { id: "d", fecha: "2026-12-10", monto: 999, direccion: "sale", anulado: true },
  { id: "e", fecha: "2026-11-20", monto: 7, direccion: "neutro", anulado: false },
];

// Sin anulados: el anulado no aparece ni suma; meses en orden de aparición.
const hidden = groupRecordsByMonth(rows, false);
assert.deepEqual(
  hidden.map((g) => [g.monthKey, g.items.map((r) => r.id), g.subtotal]),
  [
    ["2026-12", ["a", "c"], -70],
    ["2026-11", ["b", "e"], 50],
  ]
);

// Con anulados: aparece en su mes pero sigue sin sumar.
const shown = groupRecordsByMonth(rows, true);
assert.deepEqual(shown[0].items.map((r) => r.id), ["a", "c", "d"]);
assert.equal(shown[0].subtotal, -70);

// Mes sin registros activos y anulados ocultos: el grupo no existe.
assert.deepEqual(groupRecordsByMonth([rows[3]], false), []);

console.log("record-groups: ok");
