import { Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { brand } from "@/config/theme";

interface LogoProps {
  className?: string;
  iconOnly?: boolean;
  /** Nombre elegido en Ajustes → Apariencia; null = "Cuentas Claras". */
  name?: string | null;
  /** Hay logo propio: se pinta desde la variable --app-logo que fija el layout de (app). */
  customLogo?: boolean;
}

/**
 * Wordmark + icono de "Cuentas Claras". Único lugar donde se compone el
 * logo — si cambia el nombre o el ícono, se cambia aquí, no en cada pantalla.
 * El logo propio va como background-image de una variable CSS (y no como
 * <img src=data:...>) para que sus bytes viajen una sola vez en el <style>
 * del layout, no repetidos en el encabezado móvil y en la barra lateral.
 */
export function Logo({ className, iconOnly = false, name, customLogo = false }: LogoProps) {
  const label = name || brand.name;
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      {customLogo ? (
        <span
          role="img"
          aria-label={`Logo de ${label}`}
          className="size-9 shrink-0 rounded-lg bg-contain bg-center bg-no-repeat bg-[image:var(--app-logo)]"
        />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Wallet className="size-5" aria-hidden="true" />
        </span>
      )}
      {!iconOnly && (
        <span className="truncate text-lg font-semibold tracking-tight text-foreground">{label}</span>
      )}
    </div>
  );
}
