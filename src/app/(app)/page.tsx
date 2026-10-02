import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { BalanceCards } from "@/components/app/balance-cards";
import { GastoPeriodCard } from "@/components/app/gasto-period-card";
import { TransactionList, type TransactionRow } from "@/components/app/transaction-list";
import { dashboardMessages } from "@/config/messages";
import { currentMonthISO, currentYearISO, nextMonthISO } from "@/lib/format";

interface SearchParams {
  periodo?: string;
  mes?: string;
  anio?: string;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { periodo, mes, anio } = await searchParams;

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

  // Filtro de período de la tarjeta "Gasto" (pedido del usuario: por
  // defecto el mes actual, con opción de ver el año completo desde el
  // popup de `PeriodFilterDialog`). `mode` nunca viene de datos ajenos al
  // propio querystring que arma ese diálogo.
  const mode: "mes" | "anio" = periodo === "anio" ? "anio" : "mes";
  const mesActivo = mes || currentMonthISO();
  const anioActivo = anio || currentYearISO();

  const [fromDate, toDate] =
    mode === "anio"
      ? [`${anioActivo}-01-01`, `${Number(anioActivo) + 1}-01-01`]
      : [`${mesActivo}-01`, `${nextMonthISO(mesActivo)}-01`];

  const [{ data: dashboard }, { data: transactions }, { data: periodoMovimientos }] =
    await Promise.all([
      // Ya no se pide `saldo_total` (acumulado de toda la vida) — "Saldo" en
      // esta pantalla pasó a ser el neto del período activo, ver más abajo.
      // `deuda_pendiente` sigue siendo el único valor que viene de esta vista.
      supabase
        .from("titular_dashboard")
        .select("deuda_pendiente")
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
      // Ingresos y gastos del período activo (mes puntual o año completo) —
      // de aquí salen tanto "Gasto" como "Saldo" (ingresos − gastos del
      // mismo período). Se calcula aquí, siempre en el server component,
      // nunca en el cliente.
      supabase
        .from("transaction")
        .select("tipo, monto")
        .eq("titular_id", titular.id)
        .eq("estado", "activo")
        .in("tipo", ["gasto", "ingreso"])
        .gte("fecha", fromDate)
        .lt("fecha", toDate),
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

  const gastoPeriodo = (periodoMovimientos ?? [])
    .filter((m) => m.tipo === "gasto")
    .reduce((sum, m) => sum + Number(m.monto), 0);
  const ingresoPeriodo = (periodoMovimientos ?? [])
    .filter((m) => m.tipo === "ingreso")
    .reduce((sum, m) => sum + Number(m.monto), 0);
  const saldoPeriodo = ingresoPeriodo - gastoPeriodo;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {dashboardMessages.title}, {titular.nombre}
        </h1>
      </div>

      <div className="space-y-3">
        <BalanceCards
          saldoPeriodo={saldoPeriodo}
          deudaPendiente={Number(dashboard?.deuda_pendiente ?? 0)}
        />
        <GastoPeriodCard
          gasto={gastoPeriodo}
          ingreso={ingresoPeriodo}
          mode={mode}
          mes={mesActivo}
          anio={anioActivo}
        />
      </div>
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
