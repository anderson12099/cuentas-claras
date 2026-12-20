"use client";

import * as React from "react";
import { ImageUp, RotateCcw, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/brand/logo";
import { Feedback, fd, useAction } from "@/components/app/settings-sections";
import {
  removeLogo,
  resetAppearance,
  updateAppName,
  updateAppearance,
  updateLogo,
} from "@/app/(app)/ajustes/actions";
import {
  DEFAULT_ACCENT,
  DEFAULT_FONT,
  DEFAULT_PRIMARY,
  FONT_OPTIONS,
  HEX_RE,
  LOGO_MAX_BYTES,
  PRESETS,
  appearanceTokens,
} from "@/lib/appearance";
import type { AppearanceSettings } from "@/lib/settings";
import { brand } from "@/config/theme";
import { cn } from "@/lib/utils";

const fontVar = (key: string) =>
  `var(${(FONT_OPTIONS.find((f) => f.key === key) ?? FONT_OPTIONS[0]).cssVar})`;

const selectClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-sm dark:bg-input/30";

/* ------------------------------------------------------------------ */
/* Tipografía y colores                                                 */
/* ------------------------------------------------------------------ */

export function AppearanceSection({ appearance }: { appearance: AppearanceSettings }) {
  const { isPending, error, saved, run } = useAction();
  const [primary, setPrimary] = React.useState(appearance.primary ?? DEFAULT_PRIMARY);
  const [accent, setAccent] = React.useState(appearance.accent ?? DEFAULT_ACCENT);
  const [fontKey, setFontKey] = React.useState(appearance.fontKey ?? DEFAULT_FONT);

  const hex = (v: string) => v.trim().toLowerCase();
  const primaryOk = HEX_RE.test(hex(primary));
  const accentOk = HEX_RE.test(hex(accent));
  const valid = primaryOk && accentOk;
  // Mientras se escribe un hex incompleto, la vista previa usa el guardado.
  const preview = {
    primary: primaryOk ? hex(primary) : (appearance.primary ?? DEFAULT_PRIMARY),
    accent: accentOk ? hex(accent) : (appearance.accent ?? DEFAULT_ACCENT),
  };
  const tokens = appearanceTokens(preview);
  const ajustado =
    tokens.light["--primary"] !== preview.primary || tokens.dark["--primary"] !== preview.primary;

  const isDefault =
    !appearance.primary && !appearance.accent && (!appearance.fontKey || appearance.fontKey === DEFAULT_FONT);
  const preset = PRESETS.find((p) => p.primary === hex(primary) && p.accent === hex(accent));

  function save() {
    // El tema de siempre se guarda como "sin personalizar" (NULL): así la app
    // usa exactamente los tokens de globals.css, no una aproximación en hex.
    const esDefecto = hex(primary) === DEFAULT_PRIMARY && hex(accent) === DEFAULT_ACCENT;
    run(() =>
      updateAppearance(
        fd({
          fontKey: fontKey === DEFAULT_FONT ? "" : fontKey,
          colorPrimary: esDefecto ? "" : hex(primary),
          colorAccent: esDefecto ? "" : hex(accent),
        })
      )
    );
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Apariencia</CardTitle>
        <CardDescription>
          Tipo de letra y colores de toda la app. Se ve igual en el celular y en la web. Los colores
          de alertas (rojo, verde, amarillo) no cambian.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="min-w-0 space-y-6">
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium text-foreground">Temas de partida</legend>
              <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                {PRESETS.map((p) => {
                  const active = preset?.key === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPrimary(p.primary);
                        setAccent(p.accent);
                      }}
                      className={cn(
                        "flex min-h-11 min-w-0 flex-col overflow-hidden rounded-lg border text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                        active ? "border-primary ring-1 ring-primary" : "border-border hover:border-foreground/30"
                      )}
                    >
                      <span className="flex h-3 w-full" aria-hidden="true">
                        <span className="flex-[2]" style={{ background: p.primary }} />
                        <span className="flex-1" style={{ background: p.accent }} />
                      </span>
                      <span className="space-y-0.5 px-3 py-2">
                        <span className="block truncate text-sm font-semibold text-foreground">{p.name}</span>
                        <span className="block text-xs text-muted-foreground">{p.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <ColorField
                id="color-principal"
                label="Color principal"
                help="Botones, enlaces y lo seleccionado."
                value={primary}
                onChange={setPrimary}
                invalid={!primaryOk}
              />
              <ColorField
                id="color-acento"
                label="Color de acento"
                help="Fondos suaves: menú activo y etiquetas."
                value={accent}
                onChange={setAccent}
                invalid={!accentOk}
              />
            </div>
            {ajustado && (
              <p className="text-xs text-muted-foreground" role="status">
                Para que el texto en este color se lea bien, lo aclaramos u oscurecemos un poco en
                modo claro u oscuro. La vista previa muestra cómo queda.
              </p>
            )}

            <label className="block min-w-0 space-y-2">
              <span className="block text-sm font-medium text-foreground">Tipografía</span>
              <select
                value={fontKey}
                onChange={(e) => setFontKey(e.target.value as typeof fontKey)}
                className={selectClass}
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label} — {f.description}
                  </option>
                ))}
              </select>
              <span
                className="block rounded-lg bg-muted px-3 py-2 text-base text-foreground"
                style={{ fontFamily: fontVar(fontKey) }}
              >
                Mercado de la semana · $ 1.250.000
                <span className="block text-sm text-muted-foreground">
                  Áá Éé Ññ 0123456789 — así se verán títulos, textos y cifras.
                </span>
              </span>
            </label>
          </div>

          <div className="min-w-0 space-y-2 lg:sticky lg:top-8 lg:self-start">
            <p className="text-sm font-medium text-foreground">Vista previa</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
              <PreviewPanel mode="Claro" tokens={tokens.light} fontKey={fontKey} />
              <PreviewPanel mode="Oscuro" tokens={tokens.dark} fontKey={fontKey} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:col-span-2">
            <Button type="submit" className="h-11 md:h-9" disabled={!valid} loading={isPending}>
              Guardar apariencia
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 md:h-9"
              disabled={isPending || isDefault}
              onClick={() =>
                run(resetAppearance, () => {
                  setPrimary(DEFAULT_PRIMARY);
                  setAccent(DEFAULT_ACCENT);
                  setFontKey(DEFAULT_FONT);
                })
              }
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Volver a los de siempre
            </Button>
            <Feedback error={error} saved={saved} />
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function ColorField({
  id,
  label,
  help,
  value,
  onChange,
  invalid,
}: {
  id: string;
  label: string;
  help: string;
  value: string;
  onChange: (v: string) => void;
  invalid: boolean;
}) {
  const valid = HEX_RE.test(value.trim().toLowerCase());
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">
        {help}
      </p>
      <div className="flex min-w-0 items-center gap-2">
        <input
          type="color"
          aria-label={`${label}: elegir en la paleta`}
          value={valid ? value.trim().toLowerCase() : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="size-11 shrink-0 cursor-pointer rounded-lg border border-input bg-transparent p-1 md:size-9"
        />
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={7}
          spellCheck={false}
          autoCapitalize="off"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : `${id}-ayuda`}
          className="h-11 font-mono tabular-nums md:h-9"
        />
      </div>
      {invalid && (
        <p id={`${id}-error`} className="text-xs text-destructive" role="alert">
          Usa un color hex de 6 dígitos, p. ej. #2563eb.
        </p>
      )}
    </div>
  );
}

// Superficies fijas de cada modo (valores de globals.css en hex) para que el
// panel "Oscuro" se vea oscuro aunque la app esté en claro, y viceversa.
const SURFACES = {
  Claro: { "--background": "#ffffff", "--foreground": "#0a0a0a", "--muted-foreground": "#737373", "--border": "#e5e5e5" },
  Oscuro: { "--background": "#171717", "--foreground": "#fafafa", "--muted-foreground": "#a1a1a1", "--border": "#ffffff1a" },
} as const;

function PreviewPanel({
  mode,
  tokens,
  fontKey,
}: {
  mode: keyof typeof SURFACES;
  tokens: Record<string, string>;
  fontKey: string;
}) {
  return (
    <div
      aria-label={`Vista previa en modo ${mode.toLowerCase()}`}
      role="group"
      className="min-w-0 space-y-3 rounded-xl border border-border bg-background p-4 text-foreground"
      style={{ ...SURFACES[mode], ...tokens, fontFamily: fontVar(fontKey) } as React.CSSProperties}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Modo {mode.toLowerCase()}</p>
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
          Activo
        </span>
      </div>
      <div>
        <p className="text-lg font-semibold tracking-tight">Gasto de diciembre</p>
        <p className="text-2xl font-bold tabular-nums">$ 1.250.000</p>
        <p className="text-sm text-muted-foreground">
          Quedan <span className="font-semibold text-primary">$ 480.000</span> del presupuesto
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground">
          Registrar gasto
        </span>
        <span className="inline-flex h-9 items-center rounded-full border border-primary bg-primary px-3 text-sm text-primary-foreground">
          Gasto
        </span>
        <span className="inline-flex h-9 items-center rounded-full border border-border px-3 text-sm">
          Ingreso
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Logo y nombre                                                        */
/* ------------------------------------------------------------------ */

export function BrandSection({ appearance }: { appearance: AppearanceSettings }) {
  const logo = useAction();
  const nombre = useAction();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [clientError, setClientError] = React.useState<string>();
  const [name, setName] = React.useState(appearance.appName ?? "");
  const hasLogo = Boolean(appearance.logo);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Logo y nombre</CardTitle>
        <CardDescription>
          Se muestran en el encabezado del celular y en la barra lateral. La pantalla de inicio de
          sesión conserva el logo de siempre.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3">
          <div className="flex min-w-0 items-center gap-3 rounded-lg bg-muted px-3 py-3">
            <Logo name={appearance.appName} customLogo={hasLogo} />
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              // Aviso rápido; el servidor vuelve a validar tamaño y tipo real.
              if (file.size > LOGO_MAX_BYTES) {
                setClientError("La imagen pesa más de 200 KB. Usa una más liviana.");
                return;
              }
              setClientError(undefined);
              const data = new FormData();
              data.set("logo", file);
              logo.run(() => updateLogo(data));
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 md:h-9"
              loading={logo.isPending}
              onClick={() => fileRef.current?.click()}
            >
              <ImageUp className="size-4" aria-hidden="true" />
              Cambiar logo
            </Button>
            {hasLogo && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 md:h-9"
                disabled={logo.isPending}
                onClick={() => logo.run(removeLogo)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Quitar
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG o WebP de máximo 200 KB. Mejor cuadrada.</p>
          <Feedback error={clientError ?? logo.error} saved={logo.saved} />
        </div>

        <form
          className="space-y-2 border-t border-border pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            nombre.run(() => updateAppName(fd({ appName: name })));
          }}
        >
          <label htmlFor="app-name" className="block text-sm font-medium text-foreground">
            Nombre de la app
          </label>
          <div className="flex min-w-0 items-center gap-2">
            <Input
              id="app-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={brand.name}
              maxLength={30}
              className="h-11 md:h-9"
            />
            <Button type="submit" variant="outline" className="h-11 shrink-0 md:h-9" loading={nombre.isPending}>
              Guardar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Déjalo vacío para usar “{brand.name}”.</p>
          <Feedback error={nombre.error} saved={nombre.saved} />
        </form>
      </CardContent>
    </Card>
  );
}
