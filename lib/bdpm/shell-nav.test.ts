import { existsSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/bdpm",
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("next/image", () => ({
  default: (props: { alt: string }) => createElement("img", { alt: props.alt }),
}));
vi.mock("@/lib/bdpm/auth", () => ({ getBdpmAuth: () => ({ signOut: async () => {} }) }));

import { BdpmShell } from "@/components/bdpm/shell";
import { BDPM_NAV, SIGN_OUT_LABEL } from "@/lib/bdpm/nav";

const EXPECTED = ["Tugasku", "Dashboard", "Proyek", "Pipeline", "Kalender", "Weekly", "Tim", "Ide baru"];
const SUPER_APP = ["Beranda", "Pesanan", "Kirim", "CS", "Lainnya", "Pantau Token AI", "Pengaturan AI"];

function render(): string {
  return renderToStaticMarkup(
    // eslint-disable-next-line react/no-children-prop
    createElement(BdpmShell, { session: { name: "Uji", identifier: "uji@redigma.id" }, children: createElement("p", null, "isi") }),
  );
}

function navBlocks(html: string): string[] {
  return html.match(/<nav\b[\s\S]*?<\/nav>/g) ?? [];
}

function labelsOf(block: string): string[] {
  return [...block.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].replace(/<[^>]*>/g, "").trim());
}

describe("navigasi BD/PM", () => {
  it("daftar navigasi persis Tugasku, Dashboard, Proyek, Pipeline, Kalender, Weekly, Tim, Ide baru", () => {
    expect(BDPM_NAV.map((i) => i.label)).toEqual(EXPECTED);
    expect(SIGN_OUT_LABEL).toBe("Keluar");
  });

  it("setiap tujuan punya halaman (tidak ada rute mati)", () => {
    for (const item of BDPM_NAV) {
      const dir = path.join(process.cwd(), "app", item.href);
      expect(existsSync(path.join(dir, "page.tsx")), item.href).toBe(true);
    }
  });

  it("navigasi desktop (sisi) dan mobile (bawah) hanya berisi item itu", () => {
    const blocks = navBlocks(render());
    expect(blocks).toHaveLength(2);
    for (const b of blocks) {
      expect(labelsOf(b)).toEqual(EXPECTED);
      expect([...b.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(BDPM_NAV.map((i) => i.href));
    }
  });

  it("tombol Keluar ada di sisi desktop dan header mobile, tanpa tautan lain", () => {
    const html = render();
    expect(html.match(/>Keluar</g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain('aria-label="Keluar"');
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(hrefs)).toEqual(new Set(BDPM_NAV.map((i) => i.href)));
  });

  it("tidak ada item Super App", () => {
    const html = render();
    for (const w of SUPER_APP) expect(html, w).not.toContain(w);
  });
});
