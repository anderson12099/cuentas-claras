import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { CreateDebtDialog } from "@/components/app/create-debt-dialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { debtMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

interface DebtRow {
  id: string;
  acreedor: string;
  monto_inicial: number;
  saldo_pendiente: number;
  estado: "activa" | "pagada";
  fecha_vencimiento: string | null;
}

export default async function DeudasPage() {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);

  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const { data: debts } = await supabase
    .from("debt")
    .select("id, acreedor, monto_inicial, saldo_pendiente, estado, fecha_vencimiento")
    .eq("titular_id", titular.id)
    .order("estado", { ascending: true })
    .order("created_at", { ascending: false });

  const items = (debts ?? []) as DebtRow[];
  const activas = items.filter((d) => d.estado === "activa");
  const pagadas = items.filter((d) => d.estado === "pagada");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {debtMessages.title}
        </h1>
        <CreateDebtDialog />
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {debtMessages.empty}
        </p>
      ) : (
        <div className="space-y-6">
          {activas.length > 0 && (
            <DebtGroup title={debtMessages.active} debts={activas} />
          )}
          {pagadas.length > 0 && <DebtGroup title={debtMessages.paid} debts={pagadas} />}
        </div>
      )}
    </div>
  );
}

function DebtGroup({ title, debts }: { title: string; debts: DebtRow[] }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold text-foreground">{title}</h2>
      <ul className="divide-y divide-border">
        {debts.map((debt) => {
          const pagado = debt.monto_inicial - debt.saldo_pendiente;
          const progressPct =
            debt.monto_inicial > 0
              ? Math.min(100, Math.max(0, (pagado / debt.monto_inicial) * 100))
              : 0;
          return (
            <li key={debt.id}>
              <Link
                href={`/deudas/${debt.id}`}
                className="flex min-w-0 flex-col gap-2 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-sm font-medium text-foreground">
                    {debt.acreedor}
                  </p>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-semibold tabular-nums",
                      debt.estado === "pagada" ? "text-success" : "text-foreground"
                    )}
                  >
                    {formatCurrency(debt.saldo_pendiente)}
                  </span>
                </div>
                <div className="h-1.5 w-full min-w-0 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      debt.estado === "pagada" ? "bg-success" : "bg-primary"
                    )}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>{debtMessages.progress(formatCurrency(pagado), formatCurrency(debt.monto_inicial))}</span>
                  {debt.fecha_vencimiento && <span>{formatDate(debt.fecha_vencimiento)}</span>}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
