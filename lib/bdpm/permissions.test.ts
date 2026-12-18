import { describe, expect, it } from "vitest";
import { canEdit, visibleFrom } from "./permissions";
import type { Actor, IdeaStatus, Stage } from "./types";

const riski: Actor = { userId: "riski", email: "riski@redigma.id", displayName: "Riski", roles: ["bd", "pm", "atasan"] };

function idea(currentStage: Stage, extra: { status?: IdeaStatus; pmId?: string | null; bdId?: string } = {}) {
  return { currentStage, status: extra.status ?? "aktif", bdId: extra.bdId ?? "riski", pmId: "pmId" in extra ? (extra.pmId ?? null) : "riski", atasanId: "riski" };
}

describe("canEdit", () => {
  it("follows the contract edit windows", () => {
    expect(canEdit("interview", idea("wawancara"), riski)).toBe(true);
    expect(canEdit("interview", idea("validasi_scqa"), riski)).toBe(false);
    expect(canEdit("scqa", idea("keputusan"), riski)).toBe(true);
    expect(canEdit("programDoc", idea("saring"), riski)).toBe(false);
    expect(canEdit("programDoc", idea("dokumen_kejelasan"), riski)).toBe(true);
    expect(canEdit("board", idea("dokumen_kejelasan"), riski)).toBe(false);
    expect(canEdit("board", idea("pemantauan"), riski)).toBe(true);
    expect(canEdit("closing", idea("pemantauan"), riski)).toBe(false);
    expect(canEdit("signOff", idea("penutupan"), riski)).toBe(true);
  });

  it("needs the assigned person, not only the role", () => {
    expect(canEdit("interview", idea("wawancara", { bdId: "orang-lain" }), riski)).toBe(false);
    expect(canEdit("board", idea("pelaksanaan", { pmId: null }), riski)).toBe(false);
    const pmOnly: Actor = { ...riski, roles: ["pm"] };
    expect(canEdit("signOff", idea("penutupan"), pmOnly)).toBe(false);
  });

  it("lets only the assigned pm propose and the assigned atasan decide scope changes", () => {
    const pmOnly: Actor = { ...riski, roles: ["pm"] };
    const atasanOnly: Actor = { ...riski, roles: ["atasan"] };
    expect(canEdit("scopeCreate", idea("pelaksanaan"), pmOnly)).toBe(true);
    expect(canEdit("scopeCreate", idea("pelaksanaan"), atasanOnly)).toBe(false);
    expect(canEdit("scopeDecision", idea("pelaksanaan"), atasanOnly)).toBe(true);
    expect(canEdit("scopeDecision", idea("pelaksanaan"), pmOnly)).toBe(false);
    expect(canEdit("scopeCreate", idea("pelaksanaan", { pmId: null }), pmOnly)).toBe(false);
    expect(canEdit("scopeCreate", idea("keputusan"), riski)).toBe(false);
    expect(canEdit("scopeDecision", idea("selesai", { status: "selesai" }), riski)).toBe(false);
  });

  it("locks terminal ideas", () => {
    expect(canEdit("assignPm", idea("tidak_dilanjutkan", { status: "tidak_dilanjutkan" }), riski)).toBe(false);
    expect(canEdit("closing", idea("selesai", { status: "selesai" }), riski)).toBe(false);
  });
});

describe("visibleFrom", () => {
  it("shows sections from their first stage", () => {
    expect(visibleFrom("scqa", "saring")).toBe(false);
    expect(visibleFrom("programDoc", "validasi_scqa")).toBe(true);
    expect(visibleFrom("board", "perencanaan")).toBe(true);
    expect(visibleFrom("scope", "dokumen_kejelasan")).toBe(false);
    expect(visibleFrom("scope", "perencanaan")).toBe(true);
    expect(visibleFrom("monitoring", "perencanaan")).toBe(false);
    expect(visibleFrom("closing", "selesai")).toBe(true);
    expect(visibleFrom("scqa", "tidak_dilanjutkan")).toBe(false);
  });
});
