"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { voidMessages, recordMessages } from "@/config/messages";
import { formatCurrency } from "@/lib/format";

/** Anular una deuda, un préstamo o una moto creados por error. La base decide si se puede. */
export function VoidEntityButton({
  label,
  backHref,
  action,
}: {
  label: string;
  backHref: string;
  action: () => Promise<{ success: boolean; error?: string }>;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | undefined>();

  function handleClick() {
    if (!window.confirm(voidMessages.confirm)) return;
    setError(undefined);
    startTransition(async () => {
      const result = await action();
      if (!result.success) return setError(result.error ?? recordMessages.error);
      router.push(backHref);
    });
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="ghost"
        className="h-11 w-full text-destructive hover:text-destructive"
        loading={isPending}
        onClick={handleClick}
      >
        {label}
      </Button>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Lo anulado sigue visible, plegado y tachado; no suma en ningún total. */
export function VoidedEntities({
  items,
}: {
  items: { id: string; nombre: string; monto: number | null }[];
}) {
  if (items.length === 0) return null;
  return (
    <details className="text-sm text-muted-foreground">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">
        {voidMessages.listTitle(items.length)}
      </summary>
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <li key={i.id} className="flex min-w-0 items-center justify-between gap-3 py-3">
            <span className="min-w-0 truncate line-through">{i.nombre}</span>
            {i.monto != null && (
              <span className="shrink-0 tabular-nums line-through">{formatCurrency(i.monto)}</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
