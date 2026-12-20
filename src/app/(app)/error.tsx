"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Si una consulta falla se dice: nunca mostrar $0 o listas vacías como si fueran datos reales. */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="space-y-4 rounded-lg border border-border p-6">
      <h1 className="text-lg font-semibold text-foreground">No pudimos cargar tu información</h1>
      <p className="text-sm text-muted-foreground">
        Tus datos no se han borrado. Revisa tu conexión e intenta de nuevo.
      </p>
      <Button className="h-11" onClick={() => retry()}>
        Reintentar
      </Button>
    </div>
  );
}
