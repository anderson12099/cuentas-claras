import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getTitulares, ACTIVE_TITULAR_COOKIE } from "@/lib/titular";
import { AppShell } from "@/components/app/app-shell";
import { getAppearance } from "@/lib/settings";
import { buildAppearanceCss, isValidLogoDataUrl } from "@/lib/appearance";

/**
 * Shell de toda la app autenticada (dashboard, movimientos y lo que siga):
 * header + navegación + botón de registro rápido. El login/registro vive
 * fuera de este grupo de rutas — no comparte este shell (no tiene sentido
 * mostrar navegación de una app en la que todavía no se ha entrado).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Segunda capa de protección — el middleware ya redirige a /login si no
  // hay sesión; esto solo evita un flash de contenido si algo falla antes.
  if (!user) {
    return null;
  }

  const [titulares, appearance] = await Promise.all([getTitulares(supabase), getAppearance(supabase)]);
  // Apariencia por login (Ajustes → Apariencia) aplicada en el servidor: sin
  // parpadeo y fuera del wrapper, así también alcanza a los diálogos (portales).
  const appearanceCss = buildAppearanceCss(appearance);
  const cookieStore = await cookies();
  const activeCookieId = cookieStore.get(ACTIVE_TITULAR_COOKIE)?.value;
  const titular =
    titulares.find((t) => t.id === activeCookieId) ?? titulares[0] ?? null;

  const [{ data: accounts }, { data: categories }, { data: cards }] = await Promise.all([
    titular
      ? supabase
          .from("account")
          .select("id, nombre")
          .eq("titular_id", titular.id)
          .eq("estado", "activo")
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
    supabase
      .from("category")
      .select("id, nombre, tipo_movimiento, sistema")
      .eq("user_id", user.id)
      .eq("estado", "activo")
      .order("nombre", { ascending: true }),
    titular
      ? supabase
          .from("debt")
          .select("id, nombre:acreedor")
          .eq("titular_id", titular.id)
          .eq("estado", "activa")
          .eq("es_tarjeta", true)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
  ]);

  return (
    <>
      {/* Solo valores validados (hex, fuente de la lista, data URL PNG/JPEG/WebP):
          buildAppearanceCss descarta cualquier otro. Al salir de (app) —p. ej.
          /login— este <style> se desmonta y vuelve la marca por defecto. */}
      {appearanceCss && <style dangerouslySetInnerHTML={{ __html: appearanceCss }} />}
      <AppShell
        titulares={titulares}
        activeTitularId={titular?.id ?? null}
        accounts={accounts ?? []}
        categories={categories ?? []}
        cards={cards ?? []}
        brand={{ name: appearance.appName, hasLogo: Boolean(appearance.logo && isValidLogoDataUrl(appearance.logo)) }}
      >
        {children}
      </AppShell>
    </>
  );
}
