import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { getUserSettings } from "@/lib/settings";
import { BalanceCards } from "@/components/app/balance-cards";
import { GastoPeriodCard } from "@/components/app/gasto-period-card";
import { PeriodFilterDialog } from "@/components/app/period-filter-dialog";
import { BudgetSection } from "@/components/app/budget-section";
import { TransactionList } from "@/components/app/transaction-list";
import { dashboardMessages } from "@/config/messages";
import { currentMonthISO, currentYearISO, nextMonthISO } from "@/lib/format";
import { computeBudget, type GrupoPresupuesto } from "@/lib/budget";
import { TRANSACTION_COLUMNS, toTransactionRow } from "@/lib/transactions";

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

  // Filtro de período de la tarjeta "Gasto" (por defecto el mes actual, o el
  // año completo desde `PeriodFilterDialog`).
  const mode: "mes" | "anio" = periodo === "anio" ? "anio" : "mes";
  const mesActivo = mes || currentMonthISO();
  const anioActivo = anio || currentYearISO();

  const [fromDate, toDate] =
    mode === "anio"
      ? [`${anioActivo}-01-01`, `${Number(anioActivo) + 1}-01-01`]
      : [`${mesActivo}-01`, `${nextMonthISO(mesActivo)}-01`];

  // Liquida antes los intereses mensuales vencidos: si no, "Por cobrar" y
  // "Deuda pendiente" saldrían sin ellos hasta abrir Préstamos.
  await supabase.rpc("accrue_loans_interest");

  const [settings, dashboardRes, transactionsRes, periodoRes] =
    await Promise.all([
      getUserSettings(supabase),
      // Deuda pendiente (deudas + moto + préstamos como deudor) y Por cobrar
      // salen de la vista `titular_dashboard` (0014, R3) — nunca se suman aquí.
      supabase
        .from("titular_dashboard")
        .select("deuda_pendiente, deuda_deudas, deuda_moto, deuda_prestamos, por_cobrar")
        .eq("titular_id", titular.id)
        .maybeSingle(),
      supabase
        .from("transaction")
        .select(TRANSACTION_COLUMNS)
        .eq("titular_id", titular.id)
        .eq("estado", "activo")
        .order("fecha", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(10),
      // Ingresos y gastos del período — de aquí salen "Gasto" y "Saldo". Desde
      // 0014 incluyen los movimientos generados por pagos, gastos de moto y
      // aportes (R2.5), así que no hay que sumar nada aparte. Consulta separada
      // de la del presupuesto: Gasto/Saldo no deben depender de
      // `category.grupo_presupuesto`.
      supabase
        .from("transaction")
        .select("tipo, monto")
        .eq("titular_id", titular.id)
        .eq("estado", "activo")
        .in("tipo", ["gasto", "ingreso"])
        .gte("fecha", fromDate)
        .lt("fecha", toDate),
    ]);

  const loadError = dashboardRes.error ?? transactionsRes.error ?? periodoRes.error;
  if (loadError) throw new Error(`No se pudo leer el inicio: ${loadError.message}`);
  const dashboard = dashboardRes.data;
  const transactions = transactionsRes.data;
  const periodoMovimientos = periodoRes.data;

  const items = (transactions ?? []).map(toTransactionRow);

  const gastoPeriodo = (periodoMovimientos ?? [])
    .filter((m) => m.tipo === "gasto")
    .reduce((sum, m) => sum + Number(m.monto), 0);
  const ingresoPeriodo = (periodoMovimientos ?? [])
    .filter((m) => m.tipo === "ingreso")
    .reduce((sum, m) => sum + Number(m.monto), 0);
  const saldoPeriodo = ingresoPeriodo - gastoPeriodo;

  // Presupuesto: gasto del período agrupado por `category.grupo_presupuesto`
  // (una categoría sin clasificar no suma a ningún grupo). "Futuro" ya incluye
  // los aportes de ahorro vía su movimiento generado (R2.9) — sin suma aparte.
  const { data: periodoGastoPorCategoria, error: budgetError } = await supabase
    .from("transaction")
    .select("monto, category:category_id(grupo_presupuesto)")
    .eq("titular_id", titular.id)
    .eq("estado", "activo")
    .eq("tipo", "gasto")
    .gte("fecha", fromDate)
    .lt("fecha", toDate);

  const gastoPorGrupo: Partial<Record<GrupoPresupuesto, number>> = {};
  if (!budgetError) {
    for (const m of periodoGastoPorCategoria ?? []) {
      const grupo = (
        m.category as unknown as { grupo_presupuesto: GrupoPresupuesto | null } | null
      )?.grupo_presupuesto;
      if (!grupo) continue;
      gastoPorGrupo[grupo] = (gastoPorGrupo[grupo] ?? 0) + Number(m.monto);
    }
  }

  const budgetGroups = computeBudget(ingresoPeriodo, gastoPorGrupo, settings.percentages);
  const sinIngresos = ingresoPeriodo <= 0;

  const gastoCard = (
    <GastoPeriodCard
      gasto={gastoPeriodo}
      ingreso={ingresoPeriodo}
      metaAhorroPct={settings.metaAhorroPct}
      principal={sinIngresos}
    />
  );

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* M8: un solo selector de período, común a "Saldo" y "Gasto". */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-xl font-semibold tracking-tight text-foreground lg:text-2xl">
          {dashboardMessages.title}, {titular.nombre}
        </h1>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">
            {dashboardMessages.periodFilter.title}
          </span>
          <PeriodFilterDialog mode={mode} mes={mesActivo} anio={anioActivo} />
        </div>
      </div>

      {/* Móvil: pila (Gasto + rejilla 2×n de BalanceCards). Escritorio: una
          fila de indicadores (BalanceCards usa lg:contents). */}
      <div className="space-y-3 lg:grid lg:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] lg:gap-4 lg:space-y-0">
        {/* R2.14: sin ingresos en el período, el Gasto es el dato principal. */}
        {sinIngresos && gastoCard}
        <BalanceCards
          saldoPeriodo={saldoPeriodo}
          sinIngresos={sinIngresos}
          umbralSaldoBajo={settings.umbralSaldoBajo}
          deuda={{
            total: Number(dashboard?.deuda_pendiente ?? 0),
            deudas: Number(dashboard?.deuda_deudas ?? 0),
            moto: Number(dashboard?.deuda_moto ?? 0),
            prestamos: Number(dashboard?.deuda_prestamos ?? 0),
          }}
          porCobrar={Number(dashboard?.por_cobrar ?? 0)}
        />
        {!sinIngresos && gastoCard}
      </div>

      {/* Escritorio: presupuesto y últimos movimientos lado a lado. */}
      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <BudgetSection
          groups={budgetGroups}
          ingresoPeriodo={ingresoPeriodo}
          percentages={settings.percentages}
        />

        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">
              {dashboardMessages.recentTitle}
            </h2>
            <Link
              href="/movimientos"
              className="flex min-h-11 items-center text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              {dashboardMessages.viewAll}
            </Link>
          </div>
          <TransactionList items={items} empty={dashboardMessages.recentEmpty} />
        </div>
      </div>
    </div>
  );
}
