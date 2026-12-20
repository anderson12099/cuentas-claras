"use client";

import * as React from "react";
import { transactionMessages, recordMessages } from "@/config/messages";
import { undoTransaction, updateTransaction } from "@/app/(app)/movimientos/transaction-actions";
import { RecordList, type RecordRow } from "@/components/app/record-list";
import { EditRecordDialog, type RecordFormConfig } from "@/components/app/record-form";

export interface TransactionRow {
  id: string;
  tipo: "gasto" | "ingreso" | "transferencia" | "ajuste";
  monto: number;
  fecha: string;
  descripcion: string | null;
  accountName: string;
  categoryName: string | null;
  accountId?: string;
  categoryId?: string | null;
  estado?: "activo" | "anulado";
  /** Movimiento generado por un pago, gasto de moto, aporte o abono (0014). */
  origenTipo?: string | null;
  /** Aviso calculado al vuelo: muy por encima de lo habitual en su categoría. */
  nota?: string;
}

export interface CatalogAccount {
  id: string;
  nombre: string;
}
export interface CatalogCategory {
  id: string;
  nombre: string;
  tipo_movimiento: "gasto" | "ingreso" | "ambos";
  /** "Moto", "Pago de deudas", "Ahorro": las usan los movimientos generados. */
  sistema?: boolean;
}

/** Cuentas y categorías del titular activo, cargadas una vez en el layout (AppShell). */
export const CatalogContext = React.createContext<{
  accounts: CatalogAccount[];
  categories: CatalogCategory[];
  /** Tarjetas de crédito activas (deudas con `es_tarjeta`). */
  cards: CatalogAccount[];
  /** Los demás titulares del login: pueden deberle al activo. */
  deudores: CatalogAccount[];
}>({ accounts: [], categories: [], cards: [], deudores: [] });

function toRecord(t: TransactionRow): RecordRow {
  const isIngreso = t.tipo === "ingreso";
  return {
    id: t.id,
    titulo:
      t.descripcion ||
      t.categoryName ||
      (isIngreso ? transactionMessages.type.ingreso : transactionMessages.type.gasto),
    contexto: [t.descripcion ? t.categoryName : null, t.accountName].filter(Boolean).join(" · "),
    fecha: t.fecha,
    monto: t.monto,
    direccion: isIngreso ? "entra" : "sale",
    nota: t.nota,
    anulado: t.estado === "anulado",
    privado: isIngreso,
    link: t.origenTipo ? recordMessages.origen[t.origenTipo] : undefined,
  };
}

/**
 * Movimientos (Inicio y /movimientos) sobre la lista única de registros.
 * Manuales: tocar → editar (R6.1) o anular. Generados: "Ver en …" (R2.12).
 */
export function TransactionList({ items, empty }: { items: TransactionRow[]; empty?: string }) {
  const { accounts, categories } = React.use(CatalogContext);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const selected = items.find((t) => t.id === selectedId) ?? null;

  const names = new Map([...accounts, ...categories].map((x) => [x.id, x.nombre]));

  const config: RecordFormConfig | undefined = selected
    ? {
        defaults: {
          monto: selected.monto,
          fecha: selected.fecha,
          descripcion: selected.descripcion ?? "",
          chips: {
            tipo: selected.tipo,
            accountId: selected.accountId ?? accounts[0]?.id ?? "",
            categoryId: selected.categoryId ?? "",
          },
        },
        chips: (c) => [
          {
            name: "tipo",
            label: transactionMessages.filters.type,
            options: [
              { value: "gasto", label: transactionMessages.type.gasto },
              { value: "ingreso", label: transactionMessages.type.ingreso },
            ],
          },
          {
            name: "accountId",
            label: transactionMessages.fields.cuenta.label,
            options: accounts.map((a) => ({ value: a.id, label: a.nombre })),
          },
          {
            name: "categoryId",
            label: transactionMessages.fields.categoria.label,
            options: [
              { value: "", label: "Sin categoría" },
              ...categories
                .filter((cat) => cat.tipo_movimiento === c.tipo || cat.tipo_movimiento === "ambos")
                .map((cat) => ({ value: cat.id, label: cat.nombre })),
            ],
          },
        ],
        withDescripcion: () => true,
        submitLabel: () => recordMessages.saveChanges,
        onSubmit: (fd) => updateTransaction(selected.id, fd),
      }
    : undefined;

  return (
    <>
      <RecordList
        items={items.map(toRecord)}
        empty={empty ?? transactionMessages.empty}
        onSelect={(row) => setSelectedId(row.id)}
      />
      <EditRecordDialog
        row={selected ? toRecord(selected) : null}
        onClose={() => setSelectedId(null)}
        entidadTipo="transaction"
        config={config}
        onAnular={selected ? () => undoTransaction(selected.id) : undefined}
        formatHistoryValue={(campo, valor) =>
          (campo === "category_id" || campo === "account_id") && valor
            ? (names.get(valor) ?? valor)
            : valor
        }
      />
    </>
  );
}
