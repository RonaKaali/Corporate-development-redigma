import type { ReactNode } from "react";
import { Funnel_Display } from "next/font/google";
import "@/app/bdpm/bdpm.css";

const funnel = Funnel_Display({ subsets: ["latin"], variable: "--font-funnel", display: "swap" });

export function BdpmFrame({ children }: { children: ReactNode }) {
  return <div className={`${funnel.variable} min-h-dvh bg-background font-sans text-foreground antialiased`}>{children}</div>;
}
