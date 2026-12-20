import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular, getTitulares } from "@/lib/titular";
import { fetchLoans, type LoanRow } from "@/lib/loans";
import { VoidedEntities } from "@/components/app/void-entity";
import { LoanFormDialog } from "@/components/app/loan-form-dialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { loanMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

/**
 * Préstamos que hace el titular activo ("Por cobrar") y los que le hicieron
 * como deudor-titular ("Lo que debes") — R4b. Los totales vienen de la vista
 * `titular_dashboard` (0014), nunca se suman aquí.
 */
export default async function PrestamosPage() {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const all = await fetchLoans(supabase, titular.id);
  const loans = all.filter((l) => l.estado !== "anulado");
  const [titulares, { data: totals }] = await Promise.all([
    getTitulares(supabase),
    supabase
      .from("titular_dashboard")
      .select("por_cobrar, deuda_prestamos")
      .eq("titular_id", titular.id)
      .maybeSingle(),
  ]);

  const nombres = new Map(titulares.map((t) => [t.id, t.nombre]));
  const porCobrar = loans.filter((l) => l.rol === "otorgado" && l.estado === "activo");
  const debes = loans.filter((l) => l.rol === "recibido" && l.estado === "activo");
  const pagados = loans.filter((l) => l.estado === "pagado");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {loanMessages.title}
        </h1>
        <LoanFormDialog deudores={titulares.filter((t) => t.id !== titular.id)} />
      </div>

      {loans.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {loanMessages.empty}
        </p>
      ) : (
        <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
          {porCobrar.length > 0 && (
            <LoanGroup
              title={loanMessages.porCobrar}
              total={Number(totals?.por_cobrar ?? 0)}
              loans={porCobrar}
              nombres={nombres}
            />
          )}
          {debes.length > 0 && (
            <LoanGroup
              title={loanMessages.loQueDebes}
              total={Number(totals?.deuda_prestamos ?? 0)}
              loans={debes}
              nombres={nombres}
            />
          )}
          {pagados.length > 0 && <LoanGroup title={loanMessages.paid} loans={pagados} nombres={nombres} />}
        </div>
      )}

      <VoidedEntities
        items={all
          .filter((l) => l.estado === "anulado")
          .map((l) => ({
            id: l.id,
            nombre: [l.concepto, l.persona_entidad].filter(Boolean).join(" · "),
            monto: l.monto,
          }))}
      />
    </div>
  );
}

function LoanGroup({
  title,
  total,
  loans,
  nombres,
}: {
  title: string;
  total?: number;
  loans: LoanRow[];
  nombres: Map<string, string>;
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {total !== undefined && (
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {formatCurrency(total)}
          </span>
        )}
      </div>
      <ul className="divide-y divide-border">
        {loans.map((loan) => {
          const pagado = Math.max(0, loan.monto - loan.saldo_pendiente);
          const progressPct =
            loan.monto > 0 ? Math.min(100, Math.max(0, (pagado / loan.monto) * 100)) : 0;
          // Si el titular activo es el deudor, persona_entidad es su propio nombre:
          // se muestra quién le prestó.
          const persona =
            loan.rol === "otorgado"
              ? loan.persona_entidad
              : loanMessages.recibidoDe(nombres.get(loan.titular_id) ?? "");
          const nombre = [loan.concepto, persona].filter(Boolean).join(" · ");
          return (
            <li key={loan.id}>
              <Link
                href={`/prestamos/${loan.id}`}
                className="flex min-h-14 min-w-0 flex-col justify-center gap-2 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <p className="min-w-0 truncate text-sm font-medium text-foreground">
                    {nombre}
                  </p>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-semibold tabular-nums",
                      loan.estado === "pagado" ? "text-success" : "text-foreground"
                    )}
                  >
                    {formatCurrency(loan.saldo_pendiente)}
                  </span>
                </div>
                <div
                  className="h-1.5 w-full min-w-0 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progressPct)}
                  aria-label={nombre}
                >
                  <div
                    className={cn(
                      "h-full rounded-full",
                      loan.estado === "pagado" ? "bg-success" : "bg-primary"
                    )}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span className="truncate">
                    {loanMessages.progress(formatCurrency(pagado), formatCurrency(loan.monto))}
                  </span>
                  <span className="shrink-0">{formatDate(loan.fecha)}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
