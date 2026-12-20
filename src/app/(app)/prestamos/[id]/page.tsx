import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveTitular, getTitulares } from "@/lib/titular";
import { fetchLoans } from "@/lib/loans";
import { fetchEditHistory } from "@/lib/audit-log";
import { LoanDetailView, type LoanPaymentRow } from "@/components/app/loan-detail";

export default async function LoanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const supabase = await createClient();
  const titular = await getActiveTitular(supabase);
  if (!titular) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontró un titular activo para esta cuenta.
      </p>
    );
  }

  // fetchLoans ya filtra por el titular activo (prestamista o deudor) y
  // liquida los intereses vencidos antes de leer (0013).
  const loan = (await fetchLoans(supabase, titular.id)).find((l) => l.id === id);
  if (!loan) notFound();
  if (loan.estado === "anulado") redirect("/prestamos");

  const [{ data: payments }, edits, titulares] = await Promise.all([
    supabase
      .from("loan_payment")
      .select("id, tipo, monto, fecha, estado")
      .eq("loan_id", id)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false }),
    fetchEditHistory(supabase, "loan", id),
    getTitulares(supabase),
  ]);

  return (
    <LoanDetailView
      loan={loan}
      payments={(payments ?? []).map((p) => ({ ...p, monto: Number(p.monto) })) as LoanPaymentRow[]}
      edits={edits}
      deudores={titulares.filter((t) => t.id !== titular.id)}
      prestamista={titulares.find((t) => t.id === loan.titular_id)?.nombre ?? ""}
    />
  );
}
