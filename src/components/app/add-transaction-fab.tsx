"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { AddTransactionDialog } from "@/components/app/add-transaction-dialog";
import { SavedToast, type SavedToastData } from "@/components/app/record-form";
import { recordMessages, navMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";
import type { CatalogAccount, CatalogCategory } from "@/components/app/transaction-list";

/**
 * Botón de acción flotante (docs/09-experiencia-usuario.md §1.1) + el aviso
 * de confirmación con "Deshacer" (§1.3) — el mismo `SavedToast` de todos los
 * módulos.
 */
export function AddTransactionFab({
  accounts,
  categories,
  cards,
}: {
  accounts: CatalogAccount[];
  categories: CatalogCategory[];
  cards: CatalogAccount[];
}) {
  const [open, setOpen] = React.useState(false);
  const [toast, setToast] = React.useState<SavedToastData | null>(null);
  const closeToast = React.useCallback(() => setToast(null), []);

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
        cards={cards}
        onSaved={({ monto, undo }) =>
          setToast({
            id: (toast?.id ?? 0) + 1,
            message: recordMessages.saved(formatCurrency(monto)),
            undo,
          })
        }
      />

      <SavedToast key={toast?.id ?? 0} toast={toast} onClose={closeToast} />
    </>
  );
}
