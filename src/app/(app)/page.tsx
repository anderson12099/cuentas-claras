import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { BalanceCards } from "@/components/app/balance-cards";
import { TransactionList, type TransactionRow } from "@/components/app/transaction-list";
import { dashboardMessages } from "@/config/messages";

export default async function DashboardPage() {
  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);

  if (!titular) {
    // No debería pasar — el trigger de registro siempre crea un titular
    // (0002_auto_titular.sql). Si pasa, es un dato real a mostrar, no un
    // estado a ocultar.
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const [{ data: dashboard }, { data: transactions }] = await Promise.all([
    supabase
      .from("titular_dashboard")
      .select("saldo_total, deuda_pendiente")
      .eq("titular_id", titular.id)
      .maybeSingle(),
    supabase
      .from("transaction")
      .select(
        "id, tipo, monto, fecha, descripcion, account:account_id(nombre), category:category_id(nombre)"
      )
      .eq("titular_id", titular.id)
      .eq("estado", "activo")
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const items: TransactionRow[] = (transactions ?? []).map((t) => ({
    id: t.id,
    tipo: t.tipo,
    monto: Number(t.monto),
    fecha: t.fecha,
    descripcion: t.descripcion,
    accountName: (t.account as unknown as { nombre: string } | null)?.nombre ?? "—",
    categoryName: (t.category as unknown as { nombre: string } | null)?.nombre ?? null,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {dashboardMessages.title}, {titular.nombre}
        </h1>
      </div>

      <BalanceCards
        saldoTotal={Number(dashboard?.saldo_total ?? 0)}
        deudaPendiente={Number(dashboard?.deuda_pendiente ?? 0)}
      />
      <p className="text-xs text-subtle-foreground">{dashboardMessages.pendingNote}</p>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-foreground">
          {dashboardMessages.recentTitle}
        </h2>
        <TransactionList items={items} />
      </div>
    </div>
  );
}
