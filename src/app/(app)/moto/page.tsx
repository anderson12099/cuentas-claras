import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { CreateMotorcycleDialog } from "@/components/app/create-motorcycle-dialog";
import { formatCurrency } from "@/lib/format";
import { motorcycleMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

interface MotorcycleRow {
  id: string;
  nombre: string;
  saldo_financiacion: number;
  cuota_pactada: number;
  numero_total_cuotas: number;
  cuotas_restantes: number;
  estado: "activa" | "pagada";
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

  const items = (motos ?? []) as MotorcycleRow[];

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
        <ul className="divide-y divide-border">
          {items.map((moto) => {
            const cuotasPagadas = moto.numero_total_cuotas - moto.cuotas_restantes;
            const progressPct =
              moto.numero_total_cuotas > 0
                ? Math.min(100, Math.max(0, (cuotasPagadas / moto.numero_total_cuotas) * 100))
                : 0;
            return (
              <li key={moto.id}>
                <Link
                  href={`/moto/${moto.id}`}
                  className="flex min-w-0 flex-col gap-2 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <div className="flex min-w-0 items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-medium text-foreground">
                      {moto.nombre}
                    </p>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-semibold tabular-nums",
                        moto.estado === "pagada" ? "text-success" : "text-foreground"
                      )}
                    >
                      {formatCurrency(moto.saldo_financiacion)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full min-w-0 overflow-hidden rounded-full bg-muted">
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
                      {motorcycleMessages.detail.cuotasRestantes(
                        moto.cuotas_restantes,
                        moto.numero_total_cuotas
                      )}{" "}
                      · {motorcycleMessages.detail.cuotasRestantesLabel.toLowerCase()}
                    </span>
                    <span>{formatCurrency(moto.cuota_pactada)}/cuota</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
