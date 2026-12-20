import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular, getTitulares } from "@/lib/titular";
import { fetchLoans, linkableLoans } from "@/lib/loans";
import { VoidedEntities } from "@/components/app/void-entity";
import { CreateDebtDialog } from "@/components/app/create-debt-dialog";
import { DebtCard } from "@/components/app/debt-card";
import { currentMonthISO, formatCurrency, nextMonthISO, todayISO } from "@/lib/format";
import { debtMessages } from "@/config/messages";

const DAY = 86_400_000;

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

  // R4b.3: lo que este titular debe por préstamos de otro titular también es deuda
  // suya. Va antes que los totales: fetchLoans liquida los intereses vencidos.
  const loans = await fetchLoans(supabase, titular.id);
  const prestamos = loans.filter(
    (l) => l.rol === "recibido" && l.estado === "activo"
  );
  const mes = currentMonthISO();
  const [titulares, debtsRes, totalsRes, purchasesRes, paymentsRes] = await Promise.all([
    getTitulares(supabase),
    supabase
      .from("debt")
      .select("*") // "*": la página sigue abriendo si falta correr 0021
      .eq("titular_id", titular.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("titular_dashboard")
      .select("deuda_deudas, deuda_prestamos")
      .eq("titular_id", titular.id)
      .maybeSingle(),
    supabase
      .from("debt_purchase")
      .select("debt_id, monto, fecha, loan_id, debt!inner(titular_id)")
      .eq("debt.titular_id", titular.id)
      .eq("estado", "activo"),
    supabase
      .from("debt_payment")
      .select("debt_id, monto, debt!inner(titular_id)")
      .eq("debt.titular_id", titular.id)
      .eq("estado", "activo")
      .gte("fecha", `${mes}-01`)
      .lt("fecha", `${nextMonthISO(mes)}-01`),
  ]);
  const error = debtsRes.error ?? totalsRes.error;
  if (error) throw new Error(`No se pudieron leer las deudas: ${error.message}`);

  const prestamistas = new Map(titulares.map((t) => [t.id, t.nombre]));
  const hoy = Date.parse(todayISO());
  const compras = purchasesRes.data ?? [];
  const prestamosLibres = linkableLoans(loans, new Set(compras.map((c) => c.loan_id)));
  const sumaDe = (rows: { debt_id: string; monto: number }[], id: string) =>
    rows.filter((r) => r.debt_id === id).reduce((s, r) => s + Number(r.monto), 0);
  const all = (debtsRes.data ?? []).map((d) => ({
    ...d,
    es_tarjeta: Boolean(d.es_tarjeta),
    comprasMes: sumaDe(compras.filter((c) => c.fecha.startsWith(mes)), d.id),
    pagosMes: sumaDe(paymentsRes.data ?? [], d.id),
    monto_inicial: Number(d.monto_inicial),
    saldo_pendiente: Number(d.saldo_pendiente),
    cuota_pactada: d.cuota_pactada != null ? Number(d.cuota_pactada) : null,
    dias: d.fecha_vencimiento ? Math.round((Date.parse(d.fecha_vencimiento) - hoy) / DAY) : null,
  }));
  // Lo urgente primero: vencidas, luego por fecha; sin fecha al final.
  const activas = all
    .filter((d) => d.estado === "activa")
    .sort((a, b) => (a.dias ?? 1e9) - (b.dias ?? 1e9));
  const pagadas = all.filter((d) => d.estado === "pagada");
  const vencidas = activas.filter((d) => d.dias !== null && d.dias < 0).length;
  const proxima = activas.find((d) => d.dias !== null && d.dias >= 0);

  const total =
    Number(totalsRes.data?.deuda_deudas ?? 0) + Number(totalsRes.data?.deuda_prestamos ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground lg:text-2xl">
          {debtMessages.title}
        </h1>
        <CreateDebtDialog />
      </div>

      {activas.length === 0 && prestamos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {pagadas.length > 0 ? debtMessages.allPaid : debtMessages.empty}
        </p>
      ) : (
        <dl className="flex flex-wrap items-end gap-x-10 gap-y-4 rounded-xl border border-border bg-card p-4 lg:p-5">
          <div>
            <dt className="text-sm text-muted-foreground">{debtMessages.summary.total}</dt>
            <dd className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
              {formatCurrency(total)}
            </dd>
          </div>
          {vencidas > 0 && (
            <div>
              <dt className="text-sm text-muted-foreground">{debtMessages.summary.overdue}</dt>
              <dd className="text-base font-semibold text-destructive">
                {debtMessages.summary.overdueCount(vencidas)}
              </dd>
            </div>
          )}
          {proxima && proxima.dias !== null && (
            <div className="min-w-0">
              <dt className="text-sm text-muted-foreground">{debtMessages.summary.next}</dt>
              <dd className="truncate text-base font-semibold text-foreground">
                {proxima.acreedor} · {debtMessages.due(proxima.dias)}
              </dd>
            </div>
          )}
        </dl>
      )}

      {activas.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-foreground">{debtMessages.active}</h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {activas.map((d) => (
              <DebtCard key={d.id} debt={d} loans={prestamosLibres} />
            ))}
          </ul>
        </section>
      )}

      {prestamos.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-foreground">
            {debtMessages.prestamosRecibidos}
          </h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
            {prestamos.map((l) => (
              <DebtLine
                key={l.id}
                href={`/prestamos/${l.id}`}
                nombre={[l.concepto, prestamistas.get(l.titular_id)].filter(Boolean).join(" · ")}
                valor={formatCurrency(l.saldo_pendiente)}
              />
            ))}
          </ul>
        </section>
      )}

      {pagadas.length > 0 && (
        <details open={activas.length === 0}>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-foreground">
            {debtMessages.paidCount(pagadas.length)}
          </summary>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
            {pagadas.map((d) => (
              <DebtLine
                key={d.id}
                href={`/deudas/${d.id}`}
                nombre={[d.acreedor, d.descripcion].filter(Boolean).join(" · ")}
                nota={
                  d.saldo_pendiente < 0
                    ? debtMessages.overpaid(formatCurrency(-d.saldo_pendiente))
                    : d.saldo_pendiente > 0
                      ? debtMessages.closedWith(formatCurrency(d.saldo_pendiente))
                      : undefined
                }
                valor={formatCurrency(d.monto_inicial)}
              />
            ))}
          </ul>
        </details>
      )}

      <VoidedEntities
        items={all
          .filter((d) => d.estado === "anulada")
          .map((d) => ({ id: d.id, nombre: d.acreedor, monto: d.monto_inicial }))}
      />
    </div>
  );
}

function DebtLine({
  href,
  nombre,
  nota,
  valor,
}: {
  href: string;
  nombre: string;
  nota?: string;
  valor: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-14 min-w-0 items-center gap-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{nombre}</span>
          {nota && <span className="block text-xs text-warning-text">{nota}</span>}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{valor}</span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}
