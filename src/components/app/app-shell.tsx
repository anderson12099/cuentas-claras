"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Receipt, Landmark, Bike, PiggyBank, LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { AddTransactionFab } from "@/components/app/add-transaction-fab";
import { TitularSwitcher } from "@/components/app/titular-switcher";
import { navMessages } from "@/config/messages";
import { cn } from "@/lib/utils";
import { signOut } from "@/app/(app)/actions";

const destinations = [
  { href: "/", label: navMessages.dashboard, icon: Home },
  { href: "/movimientos", label: navMessages.movimientos, icon: Receipt },
  { href: "/deudas", label: navMessages.deudas, icon: Landmark },
  { href: "/moto", label: navMessages.moto, icon: Bike },
  { href: "/ahorros", label: navMessages.ahorros, icon: PiggyBank },
] as const;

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

export function AppShell({
  titulares,
  activeTitularId,
  accounts,
  categories,
  children,
}: {
  titulares: TitularOption[];
  activeTitularId: string | null;
  accounts: AccountOption[];
  categories: CategoryOption[];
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
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/95 px-4 py-3 backdrop-blur supports-backdrop-filter:bg-background/80">
        <div className="flex min-w-0 items-center gap-1">
          <Logo iconOnly />
          {titulares.length > 0 && (
            <TitularSwitcher titulares={titulares} activeTitularId={activeTitularId} />
          )}
        </div>

        <nav className="hidden items-center gap-1 md:flex">
          {destinations.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                isActive(pathname, d.href)
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {d.label}
            </Link>
          ))}
        </nav>

        <form>
          <Button formAction={signOut} variant="ghost" size="sm">
            <LogOut className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{navMessages.signOut}</span>
          </Button>
        </form>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-24">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-background py-2 md:hidden">
        {destinations.map((d) => {
          const Icon = d.icon;
          const active = isActive(pathname, d.href);
          return (
            <Link
              key={d.href}
              href={d.href}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg px-4 py-1 text-xs font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              {d.label}
            </Link>
          );
        })}
      </nav>

      {showFab && <AddTransactionFab accounts={accounts} categories={categories} />}
    </div>
  );
}
