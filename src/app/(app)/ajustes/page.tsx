import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular, getTitulares } from "@/lib/titular";
import { getAppearance, getUserSettings } from "@/lib/settings";
import { AppearanceSection, BrandSection } from "@/components/app/appearance-section";
import {
  AlertsSection,
  BudgetSettingsSection,
  CategoriesSection,
  DeviceSection,
  TitularesSection,
  type CategorySetting,
} from "@/components/app/settings-sections";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { settingsMessages } from "@/config/messages";
import { signOut } from "@/app/(app)/actions";
import { cn } from "@/lib/utils";
import { Download, LogOut } from "lucide-react";

/**
 * Ajustes (docs/09 §6.3, docs/05 R7): módulo propio de navegación, dividido en
 * pestañas por querystring (?seccion=) para que cada vista tenga un contenido
 * acotado y balanceado, en vez de dos columnas de alturas muy distintas.
 * Lo que es por login se guarda con acciones de servidor; ocultar montos y
 * tema son por dispositivo.
 */
const TABS = [
  { key: "general", label: "General" },
  { key: "presupuesto", label: "Presupuesto y alertas" },
  { key: "categorias", label: "Categorías" },
  { key: "apariencia", label: "Apariencia" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default async function AjustesPage({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string }>;
}) {
  const { seccion } = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === seccion) ? (seccion as TabKey) : "general";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [titulares, activeTitular, settings, appearance, { data: categories, error: categoriesError }] = await Promise.all([
    getTitulares(supabase),
    getActiveTitular(supabase),
    getUserSettings(supabase),
    getAppearance(supabase),
    supabase
      .from("category")
      .select("id, nombre, tipo_movimiento, grupo_presupuesto, sistema")
      .eq("user_id", user?.id ?? "")
      .eq("estado", "activo")
      .order("nombre", { ascending: true }),
  ]);

  if (categoriesError) {
    throw new Error(`No se pudieron leer las categorías: ${categoriesError.message}`);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-foreground lg:text-2xl">
        {settingsMessages.title}
      </h1>

      <nav aria-label="Secciones de ajustes" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/ajustes?seccion=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors",
              t.key === tab
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-foreground hover:bg-muted"
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "general" && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <TitularesSection titulares={titulares} activeTitularId={activeTitular?.id ?? null} />
          <div className="min-w-0 space-y-6">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>{settingsMessages.datos.title}</CardTitle>
                <CardDescription>{settingsMessages.datos.ayuda}</CardDescription>
              </CardHeader>
              <CardContent>
                {activeTitular && (
                  <a
                    href="/movimientos/export"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline underline-offset-2"
                  >
                    <Download className="size-4 shrink-0" aria-hidden="true" />
                    {settingsMessages.datos.export(activeTitular.nombre)}
                  </a>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>{settingsMessages.sesion.title}</CardTitle>
                {user?.email && <CardDescription className="truncate">{user.email}</CardDescription>}
              </CardHeader>
              <CardContent>
                <form>
                  <Button formAction={signOut} variant="outline" className="h-11 w-full text-base">
                    <LogOut className="size-4" aria-hidden="true" />
                    {settingsMessages.sesion.signOut}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "presupuesto" && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <BudgetSettingsSection percentages={settings.percentages} />
          <AlertsSection
            umbralSaldoBajo={settings.umbralSaldoBajo}
            metaAhorroPct={settings.metaAhorroPct}
          />
        </div>
      )}

      {tab === "categorias" && (
        <CategoriesSection categories={(categories ?? []) as CategorySetting[]} />
      )}

      {tab === "apariencia" && (
        <div className="space-y-6">
          <AppearanceSection appearance={appearance} />
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <BrandSection appearance={appearance} />
            <DeviceSection />
          </div>
        </div>
      )}
    </div>
  );
}
