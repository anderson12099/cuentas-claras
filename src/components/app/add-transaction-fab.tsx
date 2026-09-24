"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { AddTransactionDialog } from "@/components/app/add-transaction-dialog";
import { transactionMessages, navMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import { undoTransaction } from "@/app/(app)/movimientos/transaction-actions";
import type { TransactionType } from "@/lib/validations/transaction";

interface AccountOption {
  id: string;
  nombre: string;
}

interface CategoryOption {
  id: string;
  nombre: string;
  tipo_movimiento: "gasto" | "ingreso" | "ambos";
}

interface Toast {
  message: string;
  transactionId?: string;
}

/**
 * Botón de acción flotante (docs/09-experiencia-usuario.md §1.1) + el
 * snackbar de confirmación con "Deshacer" (§1.3). Vive en el shell de la app
 * autenticada para estar disponible desde cualquier pantalla.
 */
export function AddTransactionFab({
  accounts,
  categories,
}: {
  accounts: AccountOption[];
  categories: CategoryOption[];
}) {
  const [open, setOpen] = React.useState(false);
  const [toast, setToast] = React.useState<Toast | null>(null);
  const [undone, setUndone] = React.useState(false);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleSaved({
    monto,
    transactionId,
  }: {
    monto: number;
    tipo: TransactionType;
    transactionId: string;
  }) {
    setUndone(false);
    setToast({ message: transactionMessages.saved(formatCurrency(monto)), transactionId });
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setToast(null), 5000);
  }

  async function handleUndo() {
    if (!toast?.transactionId) return;
    await undoTransaction(toast.transactionId);
    setUndone(true);
    setToast(null);
  }

  if (accounts.length === 0) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={navMessages.addTransaction}
        className="fixed right-5 bottom-20 z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 md:right-8 md:bottom-8"
      >
        <Plus className="size-6" aria-hidden="true" />
      </button>

      <AddTransactionDialog
        open={open}
        onOpenChange={setOpen}
        accounts={accounts}
        categories={categories}
        onSaved={handleSaved}
      />

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-36 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-lg bg-foreground px-4 py-3 text-sm text-background shadow-lg md:right-8 md:left-auto md:bottom-24"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={handleUndo}
            className="shrink-0 font-medium text-background underline underline-offset-2 hover:no-underline"
          >
            {transactionMessages.undo}
          </button>
        </div>
      )}

      {undone && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-36 z-50 mx-auto max-w-sm rounded-lg bg-foreground px-4 py-3 text-sm text-background shadow-lg md:right-8 md:left-auto md:bottom-24"
          onAnimationEnd={() => setUndone(false)}
        >
          {transactionMessages.undone}
        </div>
      )}
    </>
  );
}
