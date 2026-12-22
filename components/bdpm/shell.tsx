"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BrandLogo } from "@/components/bdpm/brand-logo";
import { DashboardIcon, PipelineIcon, PlusIcon, LogoutIcon, WeeklyIcon } from "@/components/bdpm/nav-icons";
import { DEMO_BANNER_TEXT, isDemoMode } from "@/lib/bdpm/demo-mode";
import { getBdpmAuth, type Session } from "@/lib/bdpm/auth";
import { BDPM_NAV, SIGN_OUT_LABEL } from "@/lib/bdpm/nav";

const NAV_ICONS: Record<string, typeof DashboardIcon> = {
  "/bdpm": DashboardIcon,
  "/bdpm/pipeline": PipelineIcon,
  "/bdpm/weekly": WeeklyIcon,
  "/bdpm/ide/baru": PlusIcon,
};

export const NAV_ITEMS = BDPM_NAV.map((item) => ({ ...item, icon: NAV_ICONS[item.href] }));

export function BdpmShell({ session, children }: { session: Session; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const cleanPath = pathname.replace(/\/+$/, "") || "/";

  const handleSignOut = async () => {
    try {
      await getBdpmAuth().signOut();
    } finally {
      router.replace("/login");
    }
  };

  const isItemActive = (href: string) => {
    const cleanHref = href.replace(/\/+$/, "") || "/";
    if (cleanHref === "/bdpm") {
      return cleanPath === "/bdpm";
    }
    if (cleanHref === "/bdpm/ide/baru") {
      return cleanPath.startsWith("/bdpm/ide/baru");
    }
    if (cleanHref === "/bdpm/pipeline") {
      return cleanPath.startsWith("/bdpm/pipeline") || (cleanPath.startsWith("/bdpm/ide/") && !cleanPath.startsWith("/bdpm/ide/baru"));
    }
    if (cleanHref === "/bdpm/weekly") return cleanPath.startsWith("/bdpm/weekly");
    return cleanPath === cleanHref;
  };

  return (
    <div className="app-stage">
      <div className="app-device">
        <aside className="side-nav" aria-label="Utama">
          <BrandLogo className="side-logo" />
          <nav className="side-menu">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const current = isItemActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="side-link"
                  aria-current={current ? "page" : undefined}
                >
                  <span className="nav-ico">
                    <Icon />
                  </span>
                  <span className="side-label sr-only lg:not-sr-only">{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto px-3 pb-4 text-xs">
            <div className="hidden lg:block mb-2">
              <p className="font-semibold truncate" title={session.name}>{session.name}</p>
              <p className="text-muted-foreground truncate" title={session.identifier}>{session.identifier}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-yellow w-full flex items-center justify-center gap-2"
              aria-label={SIGN_OUT_LABEL}
            >
              <LogoutIcon className="w-5 h-5" />
              <span className="hidden lg:inline">{SIGN_OUT_LABEL}</span>
            </button>
          </div>
        </aside>

        <div className="app-column">
          <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 md:hidden">
            <BrandLogo className="!justify-start" />
            <button type="button" onClick={handleSignOut} className="link text-sm font-medium">
              {SIGN_OUT_LABEL}
            </button>
          </header>
          
          {isDemoMode() ? (
            <div className="border-b border-border bg-muted px-4 py-2 text-center text-xs font-semibold" role="status">
              {DEMO_BANNER_TEXT}
            </div>
          ) : null}
          <div className="app-scroll">{children}</div>
          
          <nav className="bottom-nav" aria-label="Utama">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const current = isItemActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="nav-item"
                  aria-current={current ? "page" : undefined}
                >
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
