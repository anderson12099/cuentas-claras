// node --experimental-strip-types src/lib/appearance.check.mjs
import assert from "node:assert/strict";
import {
  contrastRatio,
  readableOn,
  ensureContrast,
  appearanceTokens,
  buildAppearanceCss,
  detectImageType,
  PRESETS,
  LIGHT_SURFACE,
  DARK_SURFACE,
} from "./appearance.ts";

// Contraste WCAG: extremos conocidos.
assert.equal(Math.round(contrastRatio("#000000", "#ffffff") * 10) / 10, 21);
assert.equal(contrastRatio("#777777", "#777777"), 1);

// Texto automático: negro sobre claros, blanco sobre oscuros, y siempre ≥4,5:1.
assert.equal(readableOn("#ffff00"), "#000000");
assert.equal(readableOn("#1e3a8a"), "#ffffff");
for (const c of ["#777777", "#808080", "#0d9488", "#f59e0b", "#7c3aed", "#ff0000", "#00ff00"]) {
  assert.ok(contrastRatio(readableOn(c), c) >= 4.5, `fg sobre ${c}`);
}

// ensureContrast: no toca un color que ya cumple; ajusta el que no.
assert.equal(ensureContrast("#1e3a8a", LIGHT_SURFACE, 4.5), "#1e3a8a");
const amarillo = ensureContrast("#ffff00", LIGHT_SURFACE, 4.5);
assert.ok(contrastRatio(amarillo, LIGHT_SURFACE) >= 4.5, "amarillo oscurecido en claro");
const navy = ensureContrast("#000080", DARK_SURFACE, 4.5);
assert.ok(contrastRatio(navy, DARK_SURFACE) >= 4.5, "navy aclarado en oscuro");

// Tokens: claro y oscuro cumplen texto primario y foregrounds.
for (const p of [...PRESETS.map((x) => x.primary), "#ffff00", "#000080", "#ffffff", "#000000"]) {
  const t = appearanceTokens({ primary: p, accent: "#fde68a" });
  assert.ok(contrastRatio(t.light["--primary"], LIGHT_SURFACE) >= 4.5, `claro ${p}`);
  assert.ok(contrastRatio(t.dark["--primary"], DARK_SURFACE) >= 4.5, `oscuro ${p}`);
  for (const m of ["light", "dark"]) {
    assert.ok(contrastRatio(t[m]["--primary-foreground"], t[m]["--primary"]) >= 4.5, `${m} fg ${p}`);
    assert.ok(contrastRatio(t[m]["--accent-foreground"], t[m]["--accent"]) >= 4.5, `${m} accent fg`);
  }
}
// Sin colores: no se toca ningún token (quedan los de globals.css).
assert.deepEqual(appearanceTokens({ primary: null, accent: null }), { light: {}, dark: {} });

// CSS: vacío por defecto; ignora valores inválidos (defensa ante inyección).
assert.equal(buildAppearanceCss({ fontKey: null, primary: null, accent: null, logo: null }), "");
assert.equal(
  buildAppearanceCss({ fontKey: "x;}body{", primary: "red;}", accent: "#12345", logo: "data:image/svg+xml;base64,AA==" }),
  ""
);
const css = buildAppearanceCss({ fontKey: "inter", primary: "#2563eb", accent: null, logo: "data:image/png;base64,iVBORw0KGgo=" });
assert.match(css, /--font-app:var\(--font-inter\)/);
assert.match(css, /html\.dark\{/);
assert.match(css, /--app-logo:url\("data:image\/png;base64,iVBORw0KGgo="\)/);
assert.ok(!css.includes("--accent:"), "accent nulo no emite --accent");

// Tipo de imagen por bytes mágicos (no por el MIME que manda el cliente).
const b = (...xs) => new Uint8Array(xs);
assert.equal(detectImageType(b(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "image/png");
assert.equal(detectImageType(b(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
assert.equal(detectImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
assert.equal(detectImageType(new TextEncoder().encode("<svg xmlns=")), null);
assert.equal(detectImageType(b()), null);

console.log("appearance: ok");
