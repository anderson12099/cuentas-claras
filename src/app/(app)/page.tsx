import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { BalanceCards } from "@/components/app/balance-cards";
import { GastoPeriodCard } from "@/components/app/gasto-period-card";
import { BudgetSection } from "@/components/app/budget-section";
import { TransactionList, type TransactionRow } from "@/components/app/transaction-list";
import { dashboardMessages } from "@/config/messages";
import { currentMonthISO, currentYearISO, nextMonthISO } from "@/lib/format";
import { computeBudget, type GrupoPresupuesto } from "@/lib/budget";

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

  // Meta de ahorro activa del titular (si existe) — su id hace falta antes
  // de poder pedir los aportes del período, así que se resuelve en una
  // consulta separada de las que corren en paralelo más abajo.
  const { data: activeGoal } = await supabase
    .from("savings_goal")
    .select("id")
    .eq("titular_id", titular.id)
    .neq("estado", "archivada")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const [
    { data: dashboard },
    { data: transactions },
    { data: periodoMovimientos },
    { data: periodoAportes },
  ] = await Promise.all([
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
    // de aquí salen "Gasto" y "Saldo". Consulta deliberadamente separada de
    // la del presupuesto (más abajo): Gasto/Saldo no deben depender de que
    // exista `category.grupo_presupuesto` — si esa columna o esa consulta
    // falla (p. ej. la migración 0011 aún no corrida en Supabase), Gasto y
    // Saldo tienen que seguir funcionando igual.
    supabase
      .from("transaction")
      .select("tipo, monto")
      .eq("titular_id", titular.id)
      .eq("estado", "activo")
      .in("tipo", ["gasto", "ingreso"])
      .gte("fecha", fromDate)
      .lt("fecha", toDate),
    // Aportes/retiros del período a la meta de ahorro activa — cuentan como
    // lo "gastado" del grupo "futuro" del presupuesto (una sola fuente de
    // verdad de cuánto se ahorró, no dos números que puedan no coincidir).
    activeGoal
      ? supabase
          .from("savings_contribution")
          .select("tipo, monto")
          .eq("savings_goal_id", activeGoal.id)
          .eq("estado", "activo")
          .gte("fecha", fromDate)
          .lt("fecha", toDate)
      : Promise.resolve({ data: [] as { tipo: string; monto: number }[] }),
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

  // Presupuesto 50/20/20/10: gasto del período agrupado por
  // `category.grupo_presupuesto` (una categoría sin clasificar no suma a
  // ningún grupo — no se inventa un reparto que el usuario no definió).
  // Consulta propia, separada de la de arriba a propósito (ver comentario
  // de esa consulta): si `category.grupo_presupuesto` todavía no existe
  // (migración 0011 pendiente) o falla por cualquier otra razón, el
  // presupuesto simplemente queda vacío — nunca debe arrastrar a Gasto/Saldo.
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

  const futuroAdicional = (periodoAportes ?? []).reduce(
    (sum, c) => sum + (c.tipo === "aporte" ? Number(c.monto) : -Number(c.monto)),
    0
  );

  const budgetGroups = computeBudget(ingresoPeriodo, gastoPorGrupo, futuroAdicional);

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

      <BudgetSection groups={budgetGroups} ingresoPeriodo={ingresoPeriodo} />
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
