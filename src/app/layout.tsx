import type { Metadata, Viewport } from "next";
import { Manrope, Geist_Mono, Inter, Nunito, DM_Sans, Source_Sans_3, Lora } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";

// Manrope: sans geométrica con terminales redondeados — más cercana al
// look pedido (referencia HOLCIM go!) que la Geist por defecto de shadcn.
// Un solo family para toda la app; el contraste título/cuerpo se logra con
// peso (700 en títulos, 400-500 en texto), no cambiando de fuente.
const fontSans = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

// Fuentes elegibles en Ajustes → Apariencia (src/lib/appearance.ts). Sin
// preload: solo se descargan si el login eligió una; el layout de (app) las
// activa fijando --font-app (globals.css). Manrope sigue siendo la única precargada.
const inter = Inter({ subsets: ["latin"], preload: false, variable: "--font-inter" });
const nunito = Nunito({ subsets: ["latin"], preload: false, variable: "--font-nunito" });
const dmSans = DM_Sans({ subsets: ["latin"], preload: false, variable: "--font-dm-sans" });
const sourceSans = Source_Sans_3({ subsets: ["latin"], preload: false, variable: "--font-source-sans" });
const lora = Lora({ subsets: ["latin"], preload: false, variable: "--font-lora" });
const optionalFontVars = [inter, nunito, dmSans, sourceSans, lora].map((f) => f.variable).join(" ");

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cuentas Claras",
  description: "Control de gastos, deudas, moto y ahorros — Anderson y Alejandra",
};

// M1: en Android el teclado encoge el viewport en vez de taparlo, así el
// panel inferior del registro rápido deja "Guardar" a la vista.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-CO"
      // next-themes pone la clase `.dark` en <html> antes de hidratar.
      suppressHydrationWarning
      className={`${fontSans.variable} ${geistMono.variable} ${optionalFontVars} h-full antialiased`}
    >
      {/* bg-background explícito (no heredado) para que no quede ningún
          borde sin pintar al hacer scroll/resize — nunca debe verse un
          degradado ni color por defecto del navegador detrás de la app. */}
      <body className="flex min-h-dvh flex-col bg-background">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
