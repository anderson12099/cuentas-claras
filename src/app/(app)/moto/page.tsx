import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { VoidedEntities } from "@/components/app/void-entity";
import { CreateMotorcycleDialog } from "@/components/app/create-motorcycle-dialog";
import { formatCurrency } from "@/lib/format";
import { motorcycleMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

interface MotorcycleRow {
  id: string;
  nombre: string;
  /** null = moto "solo gastos" (R4). */
  saldo_financiacion: number | null;
  cuota_pactada: number | null;
  numero_total_cuotas: number | null;
  cuotas_restantes: number | null;
  estado: "activa" | "pagada" | "anulada";
}

export default async function MotoPage() {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);

  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const { data: motos } = await supabase
    .from("motorcycle")
    .select(
      "id, nombre, saldo_financiacion, cuota_pactada, numero_total_cuotas, cuotas_restantes, estado"
    )
    .eq("titular_id", titular.id)
    .order("created_at", { ascending: false });

  const all = (motos ?? []) as MotorcycleRow[];
  const items = all.filter((m) => m.estado !== "anulada");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {motorcycleMessages.title}
        </h1>
        <CreateMotorcycleDialog />
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {motorcycleMessages.empty}
        </p>
      ) : (
        <ul className="divide-y divide-border lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0">
          {items.map((moto) => {
            const conCredito = moto.saldo_financiacion != null;
            const total = moto.numero_total_cuotas ?? 0;
            const restantes = moto.cuotas_restantes ?? 0;
            const progressPct =
              total > 0 ? Math.min(100, Math.max(0, ((total - restantes) / total) * 100)) : 0;
            return (
              <li key={moto.id} className="lg:border-b lg:border-border">
                <Link
                  href={`/moto/${moto.id}`}
                  className="flex min-h-14 min-w-0 flex-col justify-center gap-2 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <div className="flex min-w-0 items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-medium text-foreground">
                      {moto.nombre}
                    </p>
                    {conCredito ? (
                      <span
                        className={cn(
                          "shrink-0 text-sm font-semibold tabular-nums",
                          moto.estado === "pagada" ? "text-success" : "text-foreground"
                        )}
                      >
                        {formatCurrency(Number(moto.saldo_financiacion))}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {motorcycleMessages.soloGastosBadge}
                      </span>
                    )}
                  </div>
                  {conCredito && (
                    <>
                      <div
                        className="h-1.5 w-full min-w-0 overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(progressPct)}
                        aria-label={motorcycleMessages.detail.cuotasRestantesLabel}
                      >
                        <div
                          className={cn(
                            "h-full rounded-full",
                            moto.estado === "pagada" ? "bg-success" : "bg-primary"
                          )}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span>
                          {motorcycleMessages.detail.cuotasRestantes(restantes, total)} ·{" "}
                          {motorcycleMessages.detail.cuotasRestantesLabel.toLowerCase()}
                        </span>
                        <span>{formatCurrency(Number(moto.cuota_pactada ?? 0))}/cuota</span>
                      </div>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <VoidedEntities
        items={all
          .filter((m) => m.estado === "anulada")
          .map((m) => ({
            id: m.id,
            nombre: m.nombre,
            monto: m.saldo_financiacion != null ? Number(m.saldo_financiacion) : null,
          }))}
      />
    </div>
  );
}
