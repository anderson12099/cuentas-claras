"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Tema claro/oscuro/sistema (Ajustes → Apariencia, R7). next-themes pone la
 * clase `.dark` en <html> con un script inline antes del primer pintado (sin
 * destello) y guarda la preferencia en localStorage: es por dispositivo.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}
