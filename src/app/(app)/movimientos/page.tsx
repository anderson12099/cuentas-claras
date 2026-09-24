import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { TransactionList, type TransactionRow } from "@/components/app/transaction-list";
import { transactionMessages } from "@/config/messages";

interface SearchParams {
  tipo?: string;
  categoria?: string;
  cuenta?: string;
  q?: string;
}

export default async function MovimientosPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { tipo, categoria, cuenta, q } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const titular = await getActiveTitular(supabase);

  if (!user || !titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  const [{ data: accounts }, { data: categories }] = await Promise.all([
    supabase.from("account").select("id, nombre").eq("titular_id", titular.id).order("nombre"),
    supabase.from("category").select("id, nombre").eq("user_id", user.id).order("nombre"),
  ]);

  let query = supabase
    .from("transaction")
    .select(
      "id, tipo, monto, fecha, descripcion, account:account_id(nombre), category:category_id(nombre)"
    )
    .eq("titular_id", titular.id)
    .eq("estado", "activo")
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (tipo === "gasto" || tipo === "ingreso") query = query.eq("tipo", tipo);
  if (categoria) query = query.eq("category_id", categoria);
  if (cuenta) query = query.eq("account_id", cuenta);
  if (q) query = query.ilike("descripcion", `%${q}%`);

  const { data: transactions } = await query;

  const items: TransactionRow[] = (transactions ?? []).map((t) => ({
    id: t.id,
    tipo: t.tipo,
    monto: Number(t.monto),
    fecha: t.fecha,
    descripcion: t.descripcion,
    accountName: (t.account as unknown as { nombre: string } | null)?.nombre ?? "—",
    categoryName: (t.category as unknown as { nombre: string } | null)?.nombre ?? null,
  }));

  const hasFilters = Boolean(tipo || categoria || cuenta || q);
  const selectClass =
    "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">Movimientos</h1>

      {/* Filtros combinables vía querystring — sin JS, funciona con
          navegación normal y es fácil de enlazar (docs/09-experiencia-usuario.md §3.2). */}
      <form className="flex flex-wrap items-center gap-2" method="get">
        <select name="tipo" defaultValue={tipo ?? ""} className={selectClass}>
          <option value="">{transactionMessages.filters.all}</option>
          <option value="gasto">{transactionMessages.type.gasto}</option>
          <option value="ingreso">{transactionMessages.type.ingreso}</option>
        </select>

        <select name="categoria" defaultValue={categoria ?? ""} className={selectClass}>
          <option value="">{transactionMessages.filters.category}</option>
          {(categories ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>

        <select name="cuenta" defaultValue={cuenta ?? ""} className={selectClass}>
          <option value="">{transactionMessages.filters.account}</option>
          {(accounts ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>

        <input
          type="search"
          name="q"
          defaultValue={q ?? ""}
          placeholder={transactionMessages.filters.searchPlaceholder}
          className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />

        <button
          type="submit"
          className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/80"
        >
          {transactionMessages.filters.apply}
        </button>
        {hasFilters && (
          <a
            href="/movimientos"
            className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            {transactionMessages.filters.clear}
          </a>
        )}
      </form>

      <TransactionList items={items} />
    </div>
  );
}
