"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { CalendarNavIcon, DashboardIcon, PipelineIcon, PlusIcon, LogoutIcon, MyWorkIcon, ProjectIcon, TeamIcon, WeeklyIcon } from "@/components/bdpm/nav-icons";
import { RecordingPill } from "@/components/bdpm/meeting-recorder";
import { DEMO_BANNER_TEXT, isDemoMode } from "@/lib/bdpm/demo-mode";
import { getBdpmAuth, type Session } from "@/lib/bdpm/auth";
import { BDPM_NAV, SIGN_OUT_LABEL } from "@/lib/bdpm/nav";

const NAV_ICONS: Record<string, typeof DashboardIcon> = {
  "/bdpm/tugasku": MyWorkIcon,
  "/bdpm": DashboardIcon,
  "/bdpm/proyek": ProjectIcon,
  "/bdpm/pipeline": PipelineIcon,
  "/bdpm/kalender": CalendarNavIcon,
  "/bdpm/weekly": WeeklyIcon,
  "/bdpm/tim": TeamIcon,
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
      return cleanPath.startsWith("/bdpm/pipeline");
    }
    if (cleanHref === "/bdpm/proyek") {
      return cleanPath.startsWith("/bdpm/proyek") || (cleanPath.startsWith("/bdpm/ide/") && !cleanPath.startsWith("/bdpm/ide/baru"));
    }
    if (cleanHref === "/bdpm/tugasku") return cleanPath.startsWith("/bdpm/tugasku");
    if (cleanHref === "/bdpm/kalender") return cleanPath.startsWith("/bdpm/kalender");
    if (cleanHref === "/bdpm/weekly") return cleanPath.startsWith("/bdpm/weekly");
    if (cleanHref === "/bdpm/tim") return cleanPath.startsWith("/bdpm/tim");
    return cleanPath === cleanHref;
  };

  return (
    <div className="app-stage">
      <div className="app-device">
        <aside className="side-nav" aria-label="Utama">
          <div className="side-brand">
            <span className="side-brand-mark">
              <Image src="/brand/logomark-blue.png" width={270} height={283} alt="" priority />
            </span>
            <span className="side-brand-text">
              <Image src="/brand/wordmark-white-yellow.png" width={270} height={74} alt="Re.digma" priority />
              <span>Corporate Development</span>
            </span>
          </div>
          <p className="side-section">Tracker proyek</p>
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
                  title={item.label}
                >
                  <span className="nav-ico">
                    <Icon />
                  </span>
                  <span className="side-label sr-only lg:not-sr-only">{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="side-foot">
            <div className="side-user">
              <p className="truncate text-[13px] font-semibold text-white" title={session.name}>{session.name}</p>
              <p className="truncate text-[11px] text-[oklch(70%_0.015_250)]" title={session.identifier}>{session.identifier}</p>
            </div>
            <button type="button" onClick={handleSignOut} className="side-logout" aria-label={SIGN_OUT_LABEL}>
              <LogoutIcon className="h-4 w-4" />
              <span className="hidden lg:inline">{SIGN_OUT_LABEL}</span>
            </button>
          </div>
        </aside>

        <div className="app-column">
          <header className="mobile-top flex items-center justify-between gap-3 px-4 py-2.5 md:hidden">
            <span className="flex items-center gap-2">
              <Image src="/brand/wordmark-white-yellow.png" width={270} height={74} alt="Re.digma" className="h-5 w-auto" priority />
              <span className="text-[11px] font-semibold text-[oklch(75%_0.02_250)]">Corporate Development</span>
            </span>
            <button type="button" onClick={handleSignOut} className="text-sm font-semibold text-white">
              {SIGN_OUT_LABEL}
            </button>
          </header>

          {isDemoMode() ? (
            <div className="flex justify-center px-4 pt-3" role="status">
              <span className="demo-pill">● {DEMO_BANNER_TEXT}</span>
            </div>
          ) : null}
          <RecordingPill />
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
