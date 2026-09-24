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
  return (
    <div
      role="radiogroup"
      aria-label={props["aria-label"]}
      className={cn("flex gap-2 overflow-x-auto pb-1", className)}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value || "__none__"}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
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
