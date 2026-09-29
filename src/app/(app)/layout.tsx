import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getTitulares, ACTIVE_TITULAR_COOKIE } from "@/lib/titular";
import { AppShell } from "@/components/app/app-shell";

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

  const titulares = await getTitulares(supabase);
  const cookieStore = await cookies();
  const activeCookieId = cookieStore.get(ACTIVE_TITULAR_COOKIE)?.value;
  const titular =
    titulares.find((t) => t.id === activeCookieId) ?? titulares[0] ?? null;

  const [{ data: accounts }, { data: categories }] = await Promise.all([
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
      .select("id, nombre, tipo_movimiento")
      .eq("user_id", user.id)
      .eq("estado", "activo")
      .order("nombre", { ascending: true }),
  ]);

  return (
    <AppShell
      titulares={titulares}
      activeTitularId={titular?.id ?? null}
      accounts={accounts ?? []}
      categories={categories ?? []}
    >
      {children}
    </AppShell>
  );
}
