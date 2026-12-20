"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Receipt, Landmark, Bike, PiggyBank, HandCoins, Settings, ChartColumn } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AddTransactionFab } from "@/components/app/add-transaction-fab";
import { TitularSwitcher } from "@/components/app/titular-switcher";
import { CatalogContext } from "@/components/app/transaction-list";
import { navMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

const destinations = [
  { href: "/", label: navMessages.dashboard, icon: Home },
  { href: "/movimientos", label: navMessages.movimientos, icon: Receipt },
  { href: "/deudas", label: navMessages.deudas, icon: Landmark },
  { href: "/moto", label: navMessages.moto, icon: Bike },
  { href: "/prestamos", label: navMessages.prestamos, icon: HandCoins },
  { href: "/ahorros", label: navMessages.ahorros, icon: PiggyBank },
] as const;

const reportes = { href: "/reportes", label: navMessages.reportes, icon: ChartColumn } as const;
const ajustes = { href: "/ajustes", label: navMessages.ajustes, icon: Settings } as const;

/** "/deudas" también debe verse activo en "/deudas/<id>" (detalle). */
function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

interface AccountOption {
  id: string;
  nombre: string;
}

interface CategoryOption {
  id: string;
  nombre: string;
  tipo_movimiento: "gasto" | "ingreso" | "ambos";
}

interface TitularOption {
  id: string;
  nombre: string;
}

/**
 * Shell autenticado (docs/09 §6.7, REQUISITO DEL USUARIO):
 * - Móvil (<768px): igual que antes — header con titular, contenido en una
 *   columna y barra inferior con 6 destinos. Reportes y Ajustes van como íconos
 *   de 44×44 en el header: a 390px un 7.º ítem dejaría cada destino en ≈55px
 *   con etiquetas truncadas (§6.3).
 * - Escritorio (≥768px): barra lateral fija con los 8 destinos y el
 *   selector de titular; contenido ancho (max-w-7xl) que cada pantalla
 *   reparte en rejilla desde `lg`. El FAB de registro rápido sigue a un toque.
 */
export function AppShell({
  titulares,
  activeTitularId,
  accounts,
  categories,
  cards,
  brand,
  children,
}: {
  titulares: TitularOption[];
  activeTitularId: string | null;
  accounts: AccountOption[];
  categories: CategoryOption[];
  cards: AccountOption[];
  /** Nombre y logo propios (Ajustes → Apariencia); null/false = los de siempre. */
  brand: { name: string | null; hasLogo: boolean };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // El FAB de "Registrar gasto" solo tiene sentido en las pantallas donde se
  // listan/consultan movimientos (Inicio y Movimientos) — en Deudas/Moto/
  // Ahorros cada módulo ya tiene su propio flujo de registro (abono, pago,
  // aporte), y el FAB ahí competía visualmente y confundía (feedback de
  // Anderson tras probar producción, 2026-10-01).
  const showFab = pathname === "/" || pathname.startsWith("/movimientos");

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      {/* Escritorio: barra lateral. */}
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar px-3 py-5 text-sidebar-foreground md:flex lg:w-64">
        <Logo className="px-2" name={brand.name} customLogo={brand.hasLogo} />
        {titulares.length > 0 && (
          <TitularSwitcher
            titulares={titulares}
            activeTitularId={activeTitularId}
            className="w-full justify-between border border-sidebar-border bg-background px-3 py-2"
          />
        )}
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {[...destinations, reportes, ajustes].map((d) => {
            const Icon = d.icon;
            const active = isActive(pathname, d.href);
            return (
              <Link
                key={d.href}
                href={d.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active
                    ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary"
                    : "font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                )}
              >
                <Icon className={cn("size-5", active && "text-primary")} aria-hidden="true" />
                {d.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Móvil: header. */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/95 px-4 py-2 backdrop-blur supports-backdrop-filter:bg-background/80 md:hidden">
          <div className="flex min-w-0 items-center gap-1">
            <Logo iconOnly name={brand.name} customLogo={brand.hasLogo} />
            {titulares.length > 0 && (
              <TitularSwitcher titulares={titulares} activeTitularId={activeTitularId} />
            )}
          </div>
          <div className="flex shrink-0">
            {[reportes, ajustes].map((d) => {
              const Icon = d.icon;
              const active = isActive(pathname, d.href);
              return (
                <Link
                  key={d.href}
                  href={d.href}
                  aria-label={d.label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    active ? "bg-accent text-primary" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </header>

        <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-24 md:max-w-7xl md:px-8 md:pt-8 md:pb-12">
          <CatalogContext
            value={{
              accounts,
              categories,
              cards,
              deudores: titulares.filter((t) => t.id !== activeTitularId),
            }}
          >
            {children}
          </CatalogContext>
        </main>
      </div>

      {/* Móvil: 6 destinos a 390px, cada uno flex-1 (≈65px) con etiqueta de 10px. */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 flex items-stretch border-t border-border bg-background px-1 py-1 md:hidden"
      >
        {destinations.map((d) => {
          const Icon = d.icon;
          const active = isActive(pathname, d.href);
          return (
            <Link
              key={d.href}
              href={d.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-[10px] leading-tight transition-colors",
                active ? "font-bold text-primary" : "font-medium text-muted-foreground"
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              <span className="max-w-full truncate">{d.label}</span>
            </Link>
          );
        })}
      </nav>

      {showFab && <AddTransactionFab accounts={accounts} categories={categories} cards={cards} />}
    </div>
  );
}
