import * as React from "react";
import { formatMontoInput, montoToInput, parseMonto } from "@/lib/validations/monto";

type Kind = "monto" | "decimal" | "entero";

const clean: Record<Kind, (v: string) => string> = {
  monto: formatMontoInput,
  // Porcentajes: un solo separador, coma o punto.
  decimal: (v) => v.replace(/[^\d.,]/g, "").replace(/^([^.,]*[.,])(.*)$/, (_, a, b) => a + b.replace(/[.,]/g, "")),
  entero: (v) => v.replace(/\D/g, ""),
};

/**
 * Campo numérico de toda la app: no deja escribir letras y, si es plata, pone
 * los puntos de miles mientras se escribe. Corrige `e.target.value` antes de
 * avisar, así sirve igual con `form.register(...)` y con `value`/`onChange`.
 */
export function NumberInput({
  kind = "monto",
  onChange,
  ...props
}: React.ComponentProps<"input"> & { kind?: Kind }) {
  return (
    <input
      type="text"
      inputMode={kind === "entero" ? "numeric" : "decimal"}
      autoComplete="off"
      {...props}
      onChange={(e) => {
        const el = e.target;
        const raw = el.value;
        // "2776356.45" pegado trae punto decimal; escrito, el punto es de miles.
        const pasted = (e.nativeEvent as InputEvent).inputType === "insertFromPaste";
        const next =
          kind === "monto" && pasted && /\d/.test(raw)
            ? montoToInput(parseMonto(raw))
            : clean[kind](raw);
        if (next !== raw) {
          // El cursor queda después del mismo dígito aunque cambien los puntos.
          const keep = /[\d,]/g;
          const before = raw.slice(0, el.selectionStart ?? raw.length).match(keep)?.length ?? 0;
          el.value = next;
          let pos = 0;
          for (let n = 0; pos < next.length && n < before; pos++) if (/[\d,]/.test(next[pos])) n++;
          el.setSelectionRange(pos, pos);
        }
        onChange?.(e);
      }}
    />
  );
}
