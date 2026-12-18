import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Funnel_Display } from "next/font/google";
import "./tokens.css";
import "./print.css";

const funnel = Funnel_Display({ subsets: ["latin"], variable: "--font-funnel", display: "swap" });

export const metadata: Metadata = {
  title: { default: "R&D Tracker", template: "%s · R&D Tracker" },
  description: "Prototipe R&D Tracker REDIGMA (data contoh).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className={`${funnel.variable} min-h-dvh bg-background font-sans text-foreground antialiased`}>{children}</body>
    </html>
  );
}
