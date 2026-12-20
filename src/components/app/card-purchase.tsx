"use client";

import * as React from "react";
import { RegisterRecordButton, type RecordFormConfig } from "@/components/app/record-form";
import { CatalogContext } from "@/components/app/transaction-list";
import { registerCardPurchase, undoCardPurchase } from "@/app/(app)/deudas/actions";
import { cardMessages as m } from "@/config/messages";

/** Préstamo ya registrado que se puede enlazar a una compra. */
export interface LinkableLoan {
  id: string;
  nombre: string;
}

const CUOTAS = [1, 2, 3, 6, 12, 18, 24, 36];

/** Campos de una compra: los mismos al registrar y al editar. */
export function usePurchaseFields(): (opts: {
  /** Sin esto no se pregunta para quién es (al editar no se cambia). */
  loans?: LinkableLoan[];
  ajena?: boolean;
  cuotas?: number;
}) => Pick<RecordFormConfig, "chips" | "withDescripcion" | "montoFirst" | "textField" | "help"> {
  const { categories, deudores } = React.use(CatalogContext);
  return ({ loans, ajena, cuotas }) => ({
    montoFirst: true,
    withDescripcion: () => true,
    textField: (c) => (c.para === "otra" ? { name: "persona", ...m.persona } : null),
    help: (c) => (c.para ? (c.para.startsWith("l:") ? m.helpLinked : m.helpOther) : null),
    chips: (c) => [
      ...(loans
        ? [
            {
              name: "para",
              label: m.para,
              options: [
                { value: "", label: m.paraMi },
                ...deudores.map((t) => ({ value: `t:${t.id}`, label: t.nombre })),
                { value: "otra", label: m.paraOtra },
                ...loans.map((l) => ({ value: `l:${l.id}`, label: m.paraPrestamo(l.nombre) })),
              ],
            },
          ]
        : []),
      ...(ajena || c.para
        ? []
        : [
            {
              name: "categoryId",
              label: m.categoria,
              options: [
                { value: "", label: m.sinCategoria },
                ...categories
                  .filter((cat) => cat.tipo_movimiento !== "ingreso" && !cat.sistema)
                  .map((cat) => ({ value: cat.id, label: cat.nombre })),
              ],
            },
          ]),
      {
        name: "cuotas",
        label: m.cuotas,
        options: [...new Set([...CUOTAS, cuotas ?? 1])]
          .sort((a, b) => a - b)
          .map((n) => ({ value: String(n), label: String(n) })),
      },
    ],
  });
}

export function RegisterPurchaseButton({
  debtId,
  loans,
}: {
  debtId: string;
  loans: LinkableLoan[];
}) {
  const fields = usePurchaseFields();
  return (
    <RegisterRecordButton
      label={m.register}
      config={{
        ...fields({ loans }),
        defaults: { chips: { para: "", categoryId: "", cuotas: "1", persona: "" } },
        submitLabel: () => m.register,
        onSubmit: async (fd) => {
          const r = await registerCardPurchase(debtId, fd);
          const id = r.purchaseId;
          return { ...r, undo: id ? () => undoCardPurchase(id, debtId) : undefined };
        },
      }}
    />
  );
}
