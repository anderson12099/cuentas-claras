import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular } from "@/lib/titular";
import { fetchAllFilteredTransactions } from "@/lib/transactions";

/** Escapa un valor para CSV: solo envuelve en comillas si trae coma, comilla o salto de línea. */
function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Exportación básica a CSV de movimientos (docs/04-casos-de-uso.md, caso 21
 * — MVP). Respeta los mismos filtros combinables de `/movimientos`
 * (tipo/categoría/cuenta/mes/texto), vía `fetchAllFilteredTransactions` — el
 * mismo helper que arma la lista en pantalla, para que el archivo nunca se
 * desalinee de lo que el usuario está viendo.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const titular = await getActiveTitular(supabase);

  if (!user || !titular) {
    return NextResponse.json(
      { error: "No se encontró un titular activo para esta cuenta." },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const filters = {
    tipo: url.searchParams.get("tipo") ?? undefined,
    categoria: url.searchParams.get("categoria") ?? undefined,
    cuenta: url.searchParams.get("cuenta") ?? undefined,
    mes: url.searchParams.get("mes") ?? undefined,
    desde: url.searchParams.get("desde") ?? undefined,
    hasta: url.searchParams.get("hasta") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
  };

  const items = await fetchAllFilteredTransactions(supabase, titular.id, filters);

  const header = ["Fecha", "Tipo", "Categoría", "Cuenta", "Descripción", "Valor"];
  const rows = items.map((t) => [
    t.fecha,
    t.tipo === "gasto" ? "Gasto" : "Ingreso",
    t.categoryName ?? "",
    t.accountName,
    t.descripcion ?? "",
    String(t.monto),
  ]);

  const csv = [header, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
  // BOM UTF-8: sin esto, Excel en Windows suele mostrar mal tildes/ñ.
  const body = `﻿${csv}`;

  const filename = filters.mes ? `movimientos-${filters.mes}.csv` : "movimientos.csv";

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
