"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Archive, Check, Pencil, Plus, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChipSelect } from "@/components/app/chip-select";
import { budgetMessages, settingsMessages as m } from "@/config/messages";
import { useAmountVisibility } from "@/lib/amount-visibility";
import { BUDGET_GROUP_KEYS, DEFAULT_BUDGET_PERCENTAGES, type BudgetPercentages, type GrupoPresupuesto } from "@/lib/budget";
import { budgetPercentagesSchema } from "@/lib/validations/settings";
import { montoToInput } from "@/lib/validations/monto";
import { NumberInput } from "@/components/forms/number-input";
import { archiveTitular, createTitular, renameTitular } from "@/app/(app)/actions";
import {
  archiveCategory,
  createCategory,
  resetBudgetPercentages,
  updateAlertThresholds,
  updateBudgetPercentages,
  updateCategory,
} from "@/app/(app)/ajustes/actions";
import { cn } from "@/lib/utils";

type ActionResult = { success: boolean; error?: string };

/**
 * Ejecuta una acción de servidor de Ajustes: estado pendiente, error visible
 * y refresco de la ruta (los valores nuevos vuelven del servidor, nunca se
 * recalculan aquí).
 */
export function useAction() {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();
  const [saved, setSaved] = React.useState(false);

  function run(fn: () => Promise<ActionResult>, onSuccess?: () => void) {
    setError(undefined);
    setSaved(false);
    startTransition(async () => {
      const result = await fn();
      if (!result.success) {
        setError(result.error ?? m.error);
        return;
      }
      setSaved(true);
      onSuccess?.();
      router.refresh();
    });
  }

  return { isPending, error, saved, run };
}

export function Feedback({ error, saved }: { error?: string; saved?: boolean }) {
  if (error) {
    return (
      <p className="text-sm text-destructive" role="alert">
        {error}
      </p>
    );
  }
  return saved ? (
    <p className="text-sm text-muted-foreground" role="status">
      {m.saved}
    </p>
  ) : null;
}

export function fd(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
}

const iconButton =
  "flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40";

/** Nombre editable en línea (titulares y categorías): lápiz → campo + ✓/✕. */
function InlineName({
  nombre,
  maxLength,
  editable,
  renameLabel,
  inputLabel,
  onSave,
  children,
}: {
  nombre: string;
  maxLength: number;
  editable: boolean;
  renameLabel: string;
  inputLabel: string;
  onSave: (nombre: string, done: () => void) => void;
  children?: React.ReactNode;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(nombre);

  if (!editing) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <span className="min-w-0 truncate text-sm font-medium text-foreground">{nombre}</span>
        {children}
        {editable && (
          <button
            type="button"
            className={iconButton}
            aria-label={`${renameLabel} ${nombre}`}
            onClick={() => {
              setDraft(nombre);
              setEditing(true);
            }}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft, () => setEditing(false));
      }}
    >
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={maxLength}
        aria-label={inputLabel}
        autoFocus
        className="h-11 md:h-9"
        onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
      />
      <button type="submit" className={iconButton} aria-label={m.save}>
        <Check className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        className={iconButton}
        aria-label={m.cancel}
        onClick={() => setEditing(false)}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Titulares (R7.2)                                                     */
/* ------------------------------------------------------------------ */

export function TitularesSection({
  titulares,
  activeTitularId,
}: {
  titulares: { id: string; nombre: string }[];
  activeTitularId: string | null;
}) {
  const { isPending, error, saved, run } = useAction();
  const [nuevo, setNuevo] = React.useState("");
  const soloUno = titulares.length <= 1;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{m.titulares.title}</CardTitle>
        <CardDescription>{m.titulares.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y divide-border">
          {titulares.map((t) => (
            <li key={t.id} className="flex min-w-0 items-center gap-1 py-1">
              <InlineName
                nombre={t.nombre}
                maxLength={60}
                editable
                renameLabel={m.titulares.rename}
                inputLabel={m.titulares.renameLabel(t.nombre)}
                onSave={(nombre, done) =>
                  run(() => renameTitular(t.id, fd({ nombre })), done)
                }
              >
                {t.id === activeTitularId && (
                  <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
                    {m.titulares.active}
                  </span>
                )}
              </InlineName>
              <button
                type="button"
                className={iconButton}
                disabled={soloUno || isPending}
                aria-label={`${m.titulares.archive} ${t.nombre}`}
                title={soloUno ? m.titulares.archiveOnlyOne : undefined}
                onClick={() => {
                  if (!window.confirm(m.titulares.archiveConfirm(t.nombre))) return;
                  run(() => archiveTitular(t.id));
                }}
              >
                <Archive className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>

        <form
          className="flex min-w-0 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => createTitular(fd({ nombre: nuevo })), () => setNuevo(""));
          }}
        >
          <Input
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            placeholder={m.titulares.addLabel}
            aria-label={m.titulares.addLabel}
            maxLength={60}
            className="h-11 md:h-9"
          />
          <Button type="submit" variant="outline" className="h-11 shrink-0 md:h-9" loading={isPending}>
            <Plus className="size-4" aria-hidden="true" />
            {m.titulares.add}
          </Button>
        </form>
        <Feedback error={error} saved={saved} />
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Categorías (R7.3)                                                    */
/* ------------------------------------------------------------------ */

export interface CategorySetting {
  id: string;
  nombre: string;
  tipo_movimiento: "gasto" | "ingreso" | "ambos";
  grupo_presupuesto: GrupoPresupuesto | null;
  sistema: boolean;
}

const selectClass =
  "h-11 min-w-0 rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-sm dark:bg-input/30";

export function CategoriesSection({ categories }: { categories: CategorySetting[] }) {
  const { isPending, error, saved, run } = useAction();
  const gasto = categories.filter((c) => c.tipo_movimiento !== "ingreso");
  const ingreso = categories.filter((c) => c.tipo_movimiento === "ingreso");
  const sinClasificar = gasto.filter((c) => !c.grupo_presupuesto).length;

  function save(c: CategorySetting, changes: { nombre?: string; grupo?: string }, done?: () => void) {
    run(
      () =>
        updateCategory(
          c.id,
          fd({
            nombre: changes.nombre ?? c.nombre,
            tipoMovimiento: c.tipo_movimiento,
            grupoPresupuesto: changes.grupo ?? c.grupo_presupuesto ?? "",
          })
        ),
      done
    );
  }

  function row(c: CategorySetting, conGrupo: boolean) {
    return (
      <li key={c.id} className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1 py-1 sm:flex-nowrap">
        <InlineName
          nombre={c.nombre}
          maxLength={40}
          editable={!c.sistema}
          renameLabel={m.categorias.rename}
          inputLabel={m.categorias.renameLabel(c.nombre)}
          onSave={(nombre, done) => save(c, { nombre }, done)}
        >
          {c.sistema && (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {m.categorias.sistema}
            </span>
          )}
        </InlineName>
        {conGrupo && (
          <select
            aria-label={m.categorias.grupoLabel(c.nombre)}
            value={c.grupo_presupuesto ?? ""}
            disabled={isPending}
            className={cn(selectClass, "max-w-44")}
            onChange={(e) => {
              const grupo = e.target.value;
              if (grupo === "futuro" && c.nombre !== "Ahorro" && !window.confirm(m.categorias.futuroConfirm)) {
                e.target.value = c.grupo_presupuesto ?? "";
                return;
              }
              save(c, { grupo });
            }}
          >
            <option value="">{m.categorias.sinGrupo}</option>
            {BUDGET_GROUP_KEYS.map((k) => (
              <option key={k} value={k}>
                {budgetMessages.groups[k]}
              </option>
            ))}
          </select>
        )}
        {!c.sistema && (
          <button
            type="button"
            className={iconButton}
            disabled={isPending}
            aria-label={`${m.categorias.archive} ${c.nombre}`}
            onClick={() => {
              if (!window.confirm(m.categorias.archiveConfirm(c.nombre))) return;
              run(() => archiveCategory(c.id));
            }}
          >
            <Archive className="size-4" aria-hidden="true" />
          </button>
        )}
      </li>
    );
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{m.categorias.title}</CardTitle>
        <CardDescription>{m.categorias.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {sinClasificar > 0 && (
          <p className="rounded-md bg-warning/15 px-2 py-1 text-xs font-medium text-warning-text">
            {m.categorias.sinClasificar(sinClasificar)}
          </p>
        )}

        <section>
          <h3 className="text-xs font-semibold text-muted-foreground">{m.categorias.gasto}</h3>
          <p className="text-xs text-muted-foreground">{m.categorias.grupoAviso}</p>
          <ul className="divide-y divide-border">{gasto.map((c) => row(c, true))}</ul>
        </section>

        {ingreso.length > 0 && (
          <section>
            <h3 className="text-xs font-semibold text-muted-foreground">{m.categorias.ingreso}</h3>
            <ul className="divide-y divide-border">{ingreso.map((c) => row(c, false))}</ul>
          </section>
        )}

        <NewCategoryForm onCreate={(data, done) => run(() => createCategory(data), done)} pending={isPending} />
        <Feedback error={error} saved={saved} />
      </CardContent>
    </Card>
  );
}

function NewCategoryForm({
  onCreate,
  pending,
}: {
  onCreate: (data: FormData, done: () => void) => void;
  pending: boolean;
}) {
  const [nombre, setNombre] = React.useState("");
  const [tipo, setTipo] = React.useState<"gasto" | "ingreso" | "ambos">("gasto");
  const [grupo, setGrupo] = React.useState("");

  return (
    <form
      className="space-y-2 border-t border-border pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        onCreate(
          fd({ nombre, tipoMovimiento: tipo, grupoPresupuesto: tipo === "ingreso" ? "" : grupo }),
          () => {
            setNombre("");
            setGrupo("");
          }
        );
      }}
    >
      <p className="text-sm font-medium text-foreground">{m.categorias.newTitle}</p>
      <Input
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        placeholder={m.categorias.nameLabel}
        aria-label={m.categorias.nameLabel}
        maxLength={40}
        className="h-11 md:h-9"
      />
      <ChipSelect
        aria-label={m.categorias.tipoLabel}
        value={tipo}
        onChange={(v) => setTipo(v as typeof tipo)}
        options={(["gasto", "ingreso", "ambos"] as const).map((v) => ({
          value: v,
          label: m.categorias.tipo[v],
        }))}
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {tipo !== "ingreso" && (
          <select
            aria-label={m.categorias.grupoLabel(nombre || m.categorias.newTitle)}
            value={grupo}
            onChange={(e) => setGrupo(e.target.value)}
            className={cn(selectClass, "flex-1")}
          >
            <option value="">{m.categorias.sinGrupo}</option>
            {BUDGET_GROUP_KEYS.map((k) => (
              <option key={k} value={k}>
                {budgetMessages.groups[k]}
              </option>
            ))}
          </select>
        )}
        <Button type="submit" variant="outline" className="h-11 md:h-9" loading={pending}>
          <Plus className="size-4" aria-hidden="true" />
          {m.categorias.add}
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Presupuesto (R7.4) y alertas (R7.5)                                  */
/* ------------------------------------------------------------------ */

export function BudgetSettingsSection({ percentages }: { percentages: BudgetPercentages }) {
  const { isPending, error, saved, run } = useAction();
  const [draft, setDraft] = React.useState<Record<GrupoPresupuesto, string>>(() => ({
    necesidades: String(percentages.necesidades),
    futuro: String(percentages.futuro),
    metas: String(percentages.metas),
    ocio: String(percentages.ocio),
  }));

  // La misma regla que valida el servidor (4 enteros 0-100 que suman 100).
  const parsed = budgetPercentagesSchema.safeParse(draft);
  const suma = BUDGET_GROUP_KEYS.reduce((s, k) => s + (Number(draft[k]) || 0), 0);
  const motivo = parsed.success
    ? undefined
    : suma !== 100
      ? m.presupuesto.sumaInvalida(suma)
      : parsed.error.issues[0]?.message;
  const esDefecto = BUDGET_GROUP_KEYS.every((k) => percentages[k] === DEFAULT_BUDGET_PERCENTAGES[k]);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{m.presupuesto.title}</CardTitle>
        <CardDescription>{m.presupuesto.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateBudgetPercentages(fd(draft)));
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            {BUDGET_GROUP_KEYS.map((k) => (
              <label key={k} className="min-w-0 space-y-1">
                <span className="block truncate text-xs font-medium text-muted-foreground">
                  {budgetMessages.groups[k]}
                </span>
                <span className="flex items-center gap-1">
                  <NumberInput
                    kind="entero"
                    name={k}
                    value={draft[k]}
                    onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value.trim() }))}
                    aria-invalid={!parsed.success || undefined}
                    className="h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive md:h-9 md:text-sm"
                  />
                  <span className="text-sm text-muted-foreground" aria-hidden="true">
                    %
                  </span>
                </span>
              </label>
            ))}
          </div>
          <p
            className={cn("text-sm", motivo ? "text-destructive" : "text-muted-foreground")}
            aria-live="polite"
            id="presupuesto-suma"
          >
            {motivo ?? m.presupuesto.suma(suma)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              className="h-11 md:h-9"
              disabled={!parsed.success}
              aria-describedby="presupuesto-suma"
              loading={isPending}
            >
              {m.save}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 md:h-9"
              disabled={isPending || esDefecto}
              onClick={() =>
                run(resetBudgetPercentages, () =>
                  setDraft({
                    necesidades: String(DEFAULT_BUDGET_PERCENTAGES.necesidades),
                    futuro: String(DEFAULT_BUDGET_PERCENTAGES.futuro),
                    metas: String(DEFAULT_BUDGET_PERCENTAGES.metas),
                    ocio: String(DEFAULT_BUDGET_PERCENTAGES.ocio),
                  })
                )
              }
            >
              {m.presupuesto.reset}
            </Button>
          </div>
          <Feedback error={error} saved={saved} />
        </form>
      </CardContent>
    </Card>
  );
}

export function AlertsSection({
  umbralSaldoBajo,
  metaAhorroPct,
}: {
  umbralSaldoBajo: number;
  metaAhorroPct: number;
}) {
  const { isPending, error, saved, run } = useAction();
  const [umbral, setUmbral] = React.useState(montoToInput(umbralSaldoBajo));
  const [meta, setMeta] = React.useState(String(metaAhorroPct));

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{m.alertas.title}</CardTitle>
        <CardDescription>{m.alertas.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateAlertThresholds(fd({ umbralSaldoBajo: umbral, metaAhorroPct: meta })));
          }}
        >
          <label className="block space-y-1">
            <span className="block text-xs font-medium text-muted-foreground">{m.alertas.umbral}</span>
            <NumberInput
              value={umbral}
              onChange={(e) => setUmbral(e.target.value)}
              className="h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive md:h-9 md:text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="block text-xs font-medium text-muted-foreground">{m.alertas.meta}</span>
            <span className="flex items-center gap-1">
              <NumberInput
                kind="entero"
                value={meta}
                onChange={(e) => setMeta(e.target.value.trim())}
                className="h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-destructive md:h-9 md:text-sm"
              />
              <span className="text-sm text-muted-foreground" aria-hidden="true">
                %
              </span>
            </span>
          </label>
          <p className="text-xs text-muted-foreground">{m.alertas.nota}</p>
          <Button type="submit" className="h-11 md:h-9" loading={isPending}>
            {m.save}
          </Button>
          <Feedback error={error} saved={saved} />
        </form>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Este dispositivo: ocultar montos (localStorage) y tema (next-themes) */
/* ------------------------------------------------------------------ */

const noopSubscribe = () => () => {};

export function DeviceSection() {
  const { hidden, toggle } = useAmountVisibility();
  const { theme, setTheme } = useTheme();
  // next-themes solo conoce el tema guardado en el cliente: hasta hidratar
  // se muestra "sistema" para no desalinear el HTML del servidor.
  const mounted = React.useSyncExternalStore(noopSubscribe, () => true, () => false);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{m.dispositivo.title}</CardTitle>
        <CardDescription>{m.dispositivo.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <p id="ocultar-montos" className="text-sm font-medium text-foreground">
              {m.dispositivo.ocultar}
            </p>
            <p className="text-xs text-muted-foreground">{m.dispositivo.ocultarAyuda}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hidden}
            aria-labelledby="ocultar-montos"
            onClick={toggle}
            className="flex min-h-11 shrink-0 items-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50 rounded-full"
          >
            <span
              className={cn(
                "flex h-6 w-11 items-center rounded-full p-0.5 transition-colors",
                hidden ? "bg-primary" : "bg-input"
              )}
            >
              <span
                className={cn(
                  "size-5 rounded-full bg-background shadow transition-transform",
                  hidden && "translate-x-5"
                )}
              />
            </span>
          </button>
        </div>

        <div>
          <p className="text-sm font-medium text-foreground">{m.dispositivo.tema}</p>
          <ChipSelect
            aria-label={m.dispositivo.tema}
            value={mounted ? (theme ?? "system") : "system"}
            onChange={setTheme}
            options={(["light", "dark", "system"] as const).map((v) => ({
              value: v,
              label: m.dispositivo.temas[v],
            }))}
          />
        </div>
      </CardContent>
    </Card>
  );
}
