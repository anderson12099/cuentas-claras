// node --experimental-strip-types src/lib/validations/monto.check.mjs
import assert from "node:assert/strict";
import { parseMonto, formatMontoInput, montoToInput } from "./monto.ts";
const cases = [["2776356.45", 2776356.45], ["2.776.356,45", 2776356.45], ["$ 225.000", 225000],
  ["50.000", 50000], ["1.500", 1500], ["50,000", 50000], ["1,234,567", 1234567], ["1.234.567", 1234567], ["50,000.50", 50000.5], ["0.015", 0.015], ["0", 0], ["2500.000", 2500000], ["1,99", 1.99], ["1.99", 1.99], ["225000", 225000], ["10", 10]];
for (const [i, o] of cases) assert.equal(parseMonto(i), o, i);
for (const [i, o] of [["fgdg", ""], ["1000", "1.000"], ["1.0005", "10.005"], ["1234567,5", "1.234.567,5"], ["1,999", "1,99"],
  ["1,2,3", "1,23"], [",5", "0,5"], ["0500", "500"], ["$ 50.000", "50.000"], ["1.00", "100"], ["", ""]])
  assert.equal(formatMontoInput(i), o, i);
for (const n of [0, 5, 1000, 45.5, 225000, 2776356.45, 999999999999.99]) assert.equal(parseMonto(montoToInput(n)), n);
assert.equal(montoToInput(2776356.45), "2.776.356,45");
console.log("monto: ok");
