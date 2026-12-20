"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChipSelect } from "@/components/app/chip-select";
import { titularMessages } from "@/config/messages";
import { cn } from "@/lib/utils";
import { setActiveTitular, createTitular } from "@/app/(app)/actions";

interface TitularOption {
  id: string;
  nombre: string;
}

/**
 * Selector de titular (docs/09-experiencia-usuario.md §2, Caso de uso 0 en
 * docs/04-casos-de-uso.md). Reutiliza el diálogo + ChipSelect ya probados en
 * mobile para el registro rápido, en vez de introducir un componente de
 * dropdown nuevo sin validar en pantallas angostas.
 */
export function TitularSwitcher({
  titulares,
  activeTitularId,
  className,
}: {
  titulares: TitularOption[];
  activeTitularId: string | null;
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();
  const [nombre, setNombre] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();

  const activeTitular =
    titulares.find((t) => t.id === activeTitularId) ?? titulares[0] ?? null;

  function handleSelect(id: string) {
    setError(undefined);
    if (id === activeTitular?.id) {
      setOpen(false);
      return;
    }
    startTransition(async () => {
      const result = await setActiveTitular(id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    const trimmed = nombre.trim();
    if (!trimmed) {
      setError(titularMessages.nameRequired);
      return;
    }
    const formData = new FormData();
    formData.set("nombre", trimmed);
    startTransition(async () => {
      const result = await createTitular(formData);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setNombre("");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        // El nombre accesible empieza por el nombre visible (WCAG 2.5.3, B2).
        aria-label={`${activeTitular?.nombre ?? "—"} — ${titularMessages.switcherLabel.toLowerCase()}`}
        className={cn(
          "flex min-h-11 items-center gap-1 rounded-lg px-1.5 py-1 text-sm font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          className
        )}
      >
        <span className="max-w-24 truncate sm:max-w-40">{activeTitular?.nombre ?? "—"}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{titularMessages.dialogTitle}</DialogTitle>
          </DialogHeader>

          <ChipSelect
            aria-label={titularMessages.dialogTitle}
            value={activeTitular?.id ?? ""}
            onChange={handleSelect}
            options={titulares.map((t) => ({ value: t.id, label: t.nombre }))}
          />

          <form onSubmit={handleCreate} className="flex min-w-0 items-center gap-2 pt-2">
            <Input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder={titularMessages.namePlaceholder}
              aria-label={titularMessages.addLabel}
              maxLength={60}
            />
            <Button type="submit" size="sm" loading={isPending} className="shrink-0">
              <Plus className="size-4" aria-hidden="true" />
              {titularMessages.addSubmit}
            </Button>
          </form>

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
