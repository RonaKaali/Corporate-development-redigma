import type { ReactNode } from "react";
import localFont from "next/font/local";
import "@/app/bdpm/bdpm.css";

// Font sama dengan Redigma Super App (self-hosted, bukan Google Fonts saat build):
// Roboto untuk teks biasa, Funnel Display untuk judul & angka besar.
const roboto = localFont({
  variable: "--font-roboto",
  src: [
    { path: "../../public/fonts/roboto-latin-400.woff2", weight: "400" },
    { path: "../../public/fonts/roboto-latin-400.woff2", weight: "500" },
    { path: "../../public/fonts/roboto-latin-400.woff2", weight: "700" },
  ],
  display: "swap",
});

const funnelDisplay = localFont({
  variable: "--font-funnel-display",
  src: [
    { path: "../../public/fonts/funnel-display-latin-400.woff2", weight: "400" },
    { path: "../../public/fonts/funnel-display-latin-400.woff2", weight: "600" },
    { path: "../../public/fonts/funnel-display-latin-400.woff2", weight: "700" },
    { path: "../../public/fonts/funnel-display-latin-400.woff2", weight: "800" },
  ],
  display: "swap",
});

export function BdpmFrame({ children }: { children: ReactNode }) {
  return (
    <div className={`${roboto.variable} ${funnelDisplay.variable} min-h-dvh bg-background font-sans text-foreground antialiased`}>
      {children}
    </div>
  );
}
