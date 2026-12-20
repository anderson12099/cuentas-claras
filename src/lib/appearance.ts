/**
 * Apariencia por login (0017_apariencia.sql): tipografía, color principal y
 * de acento, logo y nombre. Funciones puras — sin imports con alias — para
 * que `appearance.check.mjs` las pruebe con node directamente.
 *
 * Los colores semánticos (destructive/success/warning/info) NO se tocan:
 * solo primary/accent (+ ring y sus equivalentes de la barra lateral).
 */

/** Fuentes disponibles. Cada una la carga next/font en src/app/layout.tsx
 *  con la variable CSS `cssVar`; Manrope (la de siempre) es la única con preload. */
export const FONT_OPTIONS = [
  { key: "manrope", label: "Manrope", description: "La de siempre, redondeada y clara", cssVar: "--font-manrope" },
  { key: "inter", label: "Inter", description: "Neutra, muy legible en pantallas pequeñas", cssVar: "--font-inter" },
  { key: "nunito", label: "Nunito", description: "Suave y amigable", cssVar: "--font-nunito" },
  { key: "dm_sans", label: "DM Sans", description: "Moderna y compacta", cssVar: "--font-dm-sans" },
  { key: "source_sans", label: "Source Sans 3", description: "Sobria, pensada para leer cifras", cssVar: "--font-source-sans" },
  { key: "lora", label: "Lora", description: "Con serifa, estilo editorial", cssVar: "--font-lora" },
] as const;

export type FontKey = (typeof FONT_OPTIONS)[number]["key"];
export const FONT_KEYS = FONT_OPTIONS.map((f) => f.key) as [FontKey, ...FontKey[]];
export const DEFAULT_FONT: FontKey = "manrope";

/** Valores de globals.css (:root) en hex, para mostrar el tema por defecto. */
export const DEFAULT_PRIMARY = "#00786c";
export const DEFAULT_ACCENT = "#d9f6f1";

export const PRESETS = [
  { key: "claras", name: "Cuentas Claras", description: "Verde azulado, el de siempre", primary: DEFAULT_PRIMARY, accent: DEFAULT_ACCENT },
  { key: "oceano", name: "Océano", description: "Azul sereno y confiable", primary: "#2563eb", accent: "#dbeafe" },
  { key: "lavanda", name: "Lavanda", description: "Violeta suave", primary: "#7c3aed", accent: "#ede9fe" },
  { key: "grafito", name: "Grafito", description: "Gris sobrio, sin distracciones", primary: "#334155", accent: "#e2e8f0" },
] as const;

/** Superficies contra las que se mide el texto en color primario. */
export const LIGHT_SURFACE = "#fafafa"; // --sidebar claro (la más oscura de las claras)
export const DARK_SURFACE = "#171717"; // --card oscuro (la más clara de las oscuras)
const DARK_BG = "#0a0a0a"; // --background oscuro

export const HEX_RE = /^#[0-9a-f]{6}$/;
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export const LOGO_MAX_BYTES = 200 * 1024;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razón de contraste WCAG 2.x (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Negro o blanco, el que más contraste dé (siempre ≥4,58:1). */
export function readableOn(hex: string): "#000000" | "#ffffff" {
  return contrastRatio("#000000", hex) >= contrastRatio("#ffffff", hex) ? "#000000" : "#ffffff";
}

/** Mezcla lineal en sRGB: t=0 → a, t=1 → b. */
export function mix(a: string, b: string, t: number): string {
  const [ca, cb] = [rgb(a), rgb(b)];
  return toHex(ca.map((v, i) => v + (cb[i] - v) * t));
}

/** Acerca `hex` a negro (fondo claro) o blanco (fondo oscuro) solo lo necesario. */
export function ensureContrast(hex: string, bg: string, min: number): string {
  const target = luminance(bg) > 0.5 ? "#000000" : "#ffffff";
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mix(hex, target, t);
    if (contrastRatio(c, bg) >= min) return c;
  }
  return target;
}

type Tokens = Record<string, string>;

/** Tokens CSS para claro y oscuro. Un color nulo no emite nada (queda globals.css). */
export function appearanceTokens({ primary, accent }: { primary: string | null; accent: string | null }) {
  const light: Tokens = {};
  const dark: Tokens = {};
  if (primary) {
    for (const [t, surface] of [[light, LIGHT_SURFACE], [dark, DARK_SURFACE]] as const) {
      const p = ensureContrast(primary, surface, 4.5);
      t["--primary"] = t["--sidebar-primary"] = p;
      t["--primary-foreground"] = t["--sidebar-primary-foreground"] = readableOn(p);
      t["--ring"] = `${p}80`;
    }
  }
  if (accent) {
    // Oscuro: el acento como tinte del fondo (30% color), igual que el teal por defecto.
    for (const [t, a] of [[light, accent], [dark, mix(accent, DARK_BG, 0.7)]] as const) {
      t["--accent"] = t["--sidebar-accent"] = a;
      t["--accent-foreground"] = t["--sidebar-accent-foreground"] = readableOn(a);
    }
  }
  return { light, dark };
}

export interface Appearance {
  fontKey: string | null;
  primary: string | null;
  accent: string | null;
  logo: string | null;
}

const decl = (t: Tokens) => Object.entries(t).map(([k, v]) => `${k}:${v};`).join("");

/**
 * CSS que el layout de (app) inyecta en el servidor (sin parpadeo). Solo usa
 * valores que pasan las mismas reglas que los CHECK de 0017 — cualquier otro
 * se ignora, así un valor raro nunca termina dentro de <style>.
 * `html:root` / `html.dark` ganan en especificidad a :root/.dark de globals.css
 * y a la clase de next/font en <html>.
 */
export function buildAppearanceCss(a: Appearance): string {
  const ok = (v: string | null) => (v && HEX_RE.test(v) ? v : null);
  const { light, dark } = appearanceTokens({ primary: ok(a.primary), accent: ok(a.accent) });
  const font = FONT_OPTIONS.find((f) => f.key === a.fontKey && f.key !== DEFAULT_FONT);
  if (font) light["--font-app"] = `var(${font.cssVar})`;
  if (a.logo && LOGO_RE.test(a.logo)) light["--app-logo"] = `url("${a.logo}")`;

  let css = "";
  if (Object.keys(light).length) css += `html:root{${decl(light)}}`;
  if (Object.keys(dark).length) css += `html.dark{${decl(dark)}}`;
  return css;
}

export function isValidLogoDataUrl(v: string): boolean {
  return LOGO_RE.test(v);
}

/** Tipo real por bytes mágicos — nunca se confía en el MIME del cliente. SVG queda fuera (puede llevar scripts). */
export function detectImageType(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, j) => bytes[i + j] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}
