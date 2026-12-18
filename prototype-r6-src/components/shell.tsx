"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import { DashboardIcon, PipelineIcon, PlusIcon, LogoutIcon } from "@/components/nav-icons";
import { APP_NAME } from "@/lib/rd/config";
import { PROTO_ROLES, clearData, loadSampleData, setRole, useStore, useRole, type ProtoRole } from "@/lib/rd/store";

function ReportIcon() {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
    </svg>
  );
}

/** BD/PM-only nav. No Super App items. */
export const NAV = [
  { href: "/", label: "Dasbor", icon: DashboardIcon },
  { href: "/projects", label: "Proyek", icon: PipelineIcon },
  { href: "/projects/new", label: "Ide baru", icon: PlusIcon },
  { href: "/reports", label: "Laporan", icon: ReportIcon },
] as const;

function isActive(path: string, href: string): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  if (href === "/") return p === "/";
  if (href === "/projects/new") return p === "/projects/new";
  if (href === "/projects") return p.startsWith("/projects") && p !== "/projects/new";
  return p.startsWith(href);
}

function ProtoBanner() {
  const role = useRole();
  const store = useStore();
  const router = useRouter();
  const projectCount = store.status === "ready" ? store.db.projects.length : 0;
  const fillSample = () => {
    if (projectCount > 0 && !window.confirm("Data saat ini akan diganti dengan 15 proyek contoh. Lanjutkan?")) return;
    loadSampleData();
    router.push("/");
  };
  const emptyAll = () => {
    if (!window.confirm("Yakin ingin mengosongkan semua data? Prototipe kembali tanpa ide.")) return;
    clearData();
    router.push("/");
  };
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-accent bg-[#fff4c2] px-4 py-1.5 text-xs" role="region" aria-label="Prototipe">
      <p>
        <strong>Prototipe {APP_NAME}</strong> · data tersimpan di browser ini saja. Mulai kosong, atau isi data contoh.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 font-semibold">
          Peran:
          <select aria-label="Peran prototipe" className="rounded-lg border border-border bg-card px-2 py-1" value={role} onChange={(e) => setRole(e.target.value as ProtoRole)}>
            {PROTO_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="rounded-lg border border-border bg-card px-2 py-1 font-semibold" onClick={fillSample}>
          Isi data contoh
        </button>
        <button type="button" className="rounded-lg border border-border bg-card px-2 py-1 font-semibold" onClick={emptyAll}>
          Kosongkan data
        </button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // Prototype has no login: Keluar returns to "Semua peran" and the dashboard.
  const signOut = () => {
    setRole("semua");
    router.push("/");
  };
  return (
    <div className="app-stage">
      <div className="app-device">
        <aside className="side-nav no-print" aria-label="Utama">
          <BrandLogo className="side-logo" />
          <p className="hidden px-3 pb-2 text-xs font-bold text-muted-foreground lg:block">{APP_NAME}</p>
          <nav className="side-menu">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className="side-link" aria-current={isActive(pathname, item.href) ? "page" : undefined}>
                  <span className="nav-ico">
                    <Icon />
                  </span>
                  <span className="side-label sr-only lg:not-sr-only">{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto px-3 pb-4 text-xs">
            <button type="button" onClick={signOut} className="btn-yellow flex w-full items-center justify-center gap-2" aria-label="Keluar">
              <LogoutIcon className="h-5 w-5" />
              <span className="hidden lg:inline">Keluar</span>
            </button>
          </div>
        </aside>
        <div className="app-column">
          <ProtoBanner />
          <header className="no-print flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 md:hidden">
            <div className="flex items-center gap-2">
              <BrandLogo className="!justify-start [&_img]:h-8" />
              <span className="text-xs font-bold text-muted-foreground">{APP_NAME}</span>
            </div>
            <button type="button" onClick={signOut} className="link text-sm font-medium">
              Keluar
            </button>
          </header>
          <div className="app-scroll">{children}</div>
          <nav className="bottom-nav no-print" aria-label="Utama">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className="nav-item" aria-current={isActive(pathname, item.href) ? "page" : undefined}>
                  <span className="nav-ico">
                    <Icon />
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}

/** Page frame: title (+ optional back link and actions). The chip row under titles is removed in r3. */
export function PageFrame({ title, back, actions, children, wide }: { title: string; back?: { href: string; label: string }; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <AppShell>
      <div className={`page-canvas min-w-0 px-4 pt-4 pb-8 ${wide ? "" : ""}`}>
        {back ? (
          <Link href={back.href} className="link no-print self-start">
            ← {back.label}
          </Link>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h1 className="min-w-0 text-[22px] font-extrabold break-words">{title}</h1>
          {actions}
        </div>
        <div className="mt-4 flex min-w-0 flex-col gap-4">{children}</div>
      </div>
    </AppShell>
  );
}
