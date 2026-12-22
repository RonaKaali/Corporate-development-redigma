import { describe, expect, it } from "vitest";
import { canDeleteProject, canEditProject, projectHref } from "./project-access";
import type { Actor } from "./types";

const actor = (userId: string, roles: Actor["roles"]): Actor => ({ userId, email: `${userId}@x`, displayName: userId, roles });
const idea = { status: "aktif" as const, bdId: "bd1", pmId: "pm1" };

describe("akses edit & hapus proyek", () => {
  it("atasan boleh edit semua proyek aktif, juga yang bukan tugasnya", () => {
    expect(canEditProject(idea, actor("lain", ["atasan"]))).toBe(true);
  });
  it("BD/PM hanya proyek yang ditugaskan", () => {
    expect(canEditProject(idea, actor("bd1", ["bd"]))).toBe(true);
    expect(canEditProject(idea, actor("pm1", ["pm"]))).toBe(true);
    expect(canEditProject(idea, actor("bd2", ["bd", "pm"]))).toBe(false);
  });
  it("proyek selesai / tidak dilanjutkan tidak bisa diedit", () => {
    expect(canEditProject({ ...idea, status: "selesai" }, actor("a", ["atasan"]))).toBe(false);
    expect(canEditProject({ ...idea, status: "tidak_dilanjutkan" }, actor("bd1", ["bd"]))).toBe(false);
  });
  it("hapus hanya atasan", () => {
    expect(canDeleteProject(actor("a", ["atasan"]))).toBe(true);
    expect(canDeleteProject(actor("b", ["bd", "pm"]))).toBe(false);
    expect(canDeleteProject(actor("c", []))).toBe(false);
  });
  it("alamat detail proyek", () => {
    expect(projectHref("abc")).toBe("/bdpm/proyek/abc");
  });
});
