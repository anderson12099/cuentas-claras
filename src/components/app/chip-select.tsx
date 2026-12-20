"use client";

import { cn } from "@/lib/utils";

export interface ChipOption {
  value: string;
  label: string;
}

interface ChipSelectProps {
  options: ChipOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  /** Para roles de single-select tipo radio (categoría/cuenta/tipo). */
  "aria-label": string;
}

/**
 * Fila de chips seleccionables (single-select) — reemplaza un <select> de
 * lista larga por el patrón "toca una vez" pedido en
 * docs/09-experiencia-usuario.md §1.2 para categoría y cuenta.
 */
export function ChipSelect({
  options,
  value,
  onChange,
  className,
  ...props
}: ChipSelectProps) {
  // M4: patrón radiogroup — una sola parada de Tab (el chip elegido, o el
  // primero si no hay) y ←/→ (también ↑/↓, Inicio/Fin) mueven la selección.
  const selectedIndex = options.findIndex((o) => o.value === value);
  const tabIndexFor = (i: number) => (i === (selectedIndex === -1 ? 0 : selectedIndex) ? 0 : -1);

  function handleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, i: number) {
    const last = options.length - 1;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? i === last ? 0 : i + 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? i === 0 ? last : i - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(options[next].value);
    const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role=radio]");
    buttons?.[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={props["aria-label"]}
      // touch-pan-x + overscroll-x-contain: dentro del diálogo (que ya
      // scrollea vertical) el navegador necesita esta pista para asignarle
      // el gesto de arrastre horizontal a esta fila en vez de absorberlo
      // el contenedor padre — sin esto el swipe sobre los chips no
      // desplaza nada en móvil. mt-1.5 separa la fila de su label; pegados
      // se leían como una sola pieza. Desde sm los chips pasan a otra línea:
      // con mouse no hay swipe y la barra de scroll tapaba la fila.
      className={cn(
        "mt-1.5 flex touch-pan-x gap-2 overflow-x-auto overscroll-x-contain pb-1 sm:flex-wrap",
        className
      )}
    >
      {options.map((opt, i) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value || "__none__"}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={tabIndexFor(i)}
            onKeyDown={(e) => handleKeyDown(e, i)}
            onClick={() => onChange(opt.value)}
            className={cn(
              "min-h-11 shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground hover:text-foreground"
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
