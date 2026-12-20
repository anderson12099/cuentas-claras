import Link from "next/link";
import { reportMessages } from "@/config/messages";
import { cn } from "@/lib/utils";

const tabs = [
  { id: "resumen", href: "/reportes", label: reportMessages.tabs.resumen },
  { id: "decidir", href: "/reportes/decidir", label: reportMessages.tabs.decidir },
] as const;

export function ReportTabs({ active }: { active: (typeof tabs)[number]["id"] }) {
  return (
    <nav aria-label={reportMessages.title} className="flex gap-6 border-b border-border">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === active ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 items-center border-b-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            t.id === active
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
