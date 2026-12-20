"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { SlidersHorizontal, ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/app/chip-select";
import { dashboardMessages } from "@/config/messages";
import { currentMonthISO, currentYearISO, formatMonthLabel } from "@/lib/format";

type Mode = "mes" | "anio";

/** "2026-10" desplazado `delta` meses -> "2026-11" / "2026-09" / etc. */
function shiftMonth(mes: string, delta: number): string {
  const [year, month] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const stepperButtonClass =
  "flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Filtro de período del dashboard (pedido del usuario: "un filtro moderno,
 * por defecto el mes actual, que abra un popup"). Reemplaza las dos tarjetas
 * fijas "Gasto de este mes"/"Gasto total del año" por una sola tarjeta de
 * Gasto con este selector: por defecto muestra el mes en curso, y desde aquí
 * se cambia a otro mes o a "Año completo" sin recargar la lista de otras
 * tarjetas (Saldo total/Deuda pendiente, que no son por período).
 *
 * Aplica el filtro navegando a `?periodo=mes&mes=YYYY-MM` o
 * `?periodo=anio&anio=YYYY` — el total se sigue calculando en el server
 * component (page.tsx), nunca aquí; este componente solo arma la URL.
 */
export function PeriodFilterDialog({
  mode,
  mes,
  anio,
}: {
  mode: Mode;
  mes: string;
  anio: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [draftMode, setDraftMode] = React.useState<Mode>(mode);
  const [draftMes, setDraftMes] = React.useState(mes);
  const [draftAnio, setDraftAnio] = React.useState(anio);

  function openDialog() {
    setDraftMode(mode);
    setDraftMes(mes);
    setDraftAnio(anio);
    setOpen(true);
  }

  function apply() {
    const params = new URLSearchParams();
    params.set("periodo", draftMode);
    if (draftMode === "mes") {
      params.set("mes", draftMes);
    } else {
      params.set("anio", draftAnio);
    }
    router.push(`${pathname}?${params.toString()}`);
    setOpen(false);
  }

  const triggerText =
    mode === "mes" ? formatMonthLabel(mes) : dashboardMessages.periodFilter.anioLabel(anio);

  const isCurrentDraft =
    draftMode === "mes" ? draftMes === currentMonthISO() : draftAnio === currentYearISO();

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={openDialog}
        // El nombre accesible empieza por el texto visible (WCAG 2.5.3).
        aria-label={`${triggerText} — ${dashboardMessages.periodFilter.triggerLabel.toLowerCase()}`}
        className="h-11 gap-1.5 border border-border px-3 text-sm font-medium text-foreground md:h-9"
      >
        <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
        {triggerText}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{dashboardMessages.periodFilter.title}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <ChipSelect
              aria-label={dashboardMessages.periodFilter.title}
              value={draftMode}
              onChange={(v) => setDraftMode(v as Mode)}
              options={[
                { value: "mes", label: dashboardMessages.periodFilter.mes },
                { value: "anio", label: dashboardMessages.periodFilter.anio },
              ]}
            />

            {draftMode === "mes" ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-1.5">
                <button
                  type="button"
                  onClick={() => setDraftMes((m) => shiftMonth(m, -1))}
                  aria-label={dashboardMessages.periodFilter.prevMonth}
                  className={stepperButtonClass}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <span className="text-sm font-medium text-foreground">
                  {formatMonthLabel(draftMes)}
                </span>
                <button
                  type="button"
                  onClick={() => setDraftMes((m) => shiftMonth(m, 1))}
                  aria-label={dashboardMessages.periodFilter.nextMonth}
                  className={stepperButtonClass}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border p-1.5">
                <button
                  type="button"
                  onClick={() => setDraftAnio((a) => String(Number(a) - 1))}
                  aria-label={dashboardMessages.periodFilter.prevYear}
                  className={stepperButtonClass}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <span className="text-sm font-medium text-foreground">{draftAnio}</span>
                <button
                  type="button"
                  onClick={() => setDraftAnio((a) => String(Number(a) + 1))}
                  aria-label={dashboardMessages.periodFilter.nextYear}
                  className={stepperButtonClass}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {!isCurrentDraft && (
              <button
                type="button"
                onClick={() =>
                  draftMode === "mes"
                    ? setDraftMes(currentMonthISO())
                    : setDraftAnio(currentYearISO())
                }
                className="text-sm font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
              >
                {dashboardMessages.periodFilter.backToToday}
              </button>
            )}

            <Button type="button" className="w-full" onClick={apply}>
              {dashboardMessages.periodFilter.apply}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
