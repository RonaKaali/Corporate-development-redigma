import { describe, expect, it } from "vitest";
import { makeSeed } from "./seed";
import {
  activityCsv,
  addUpdate,
  allPhasesComplete,
  dashboardStats,
  markDeliverable,
  phaseStates,
  projectReportCsv,
  reportFor,
  closeProject,
  toCsv,
  unmarkDeliverable,
} from "./domain";
import type { Actor } from "./types";

const NOW = new Date("2026-12-02T09:00:00");
const pm: Actor = { memberId: "m-pm1", roles: ["pm"] };

describe("seed covers the cut's dummy cases", () => {
  const db = makeSeed(NOW);
  const byId = (id: string) => db.projects.find((p) => p.id === id)!;

  it("has a project at every step 1-7 plus closed, archived, no-go and ditunda", () => {
    expect(db.projects.map((p) => p.stage)).toEqual([
      "ide", "wawancara", "pilih_brainstorm", "brainstorm_scqa", "acc_identitas", "acc_identitas", "perencanaan",
      "pengerjaan", "pengerjaan", "pengerjaan", "pengerjaan", "selesai", "selesai", "tidak_dilanjutkan", "pilih_brainstorm",
    ]);
    expect(byId("p-005").pmAcc).toBeNull();
    expect(byId("p-006").pmAcc).not.toBeNull();
    expect(byId("p-005").brainstorm?.mode).toBe("upload");
    expect(byId("p-007").tasks.length).toBeGreaterThan(0);
    expect(byId("p-014").rejection?.step).toBe(2);
    expect(byId("p-015").prdStatus).toBe("ditunda");
    expect(byId("p-004").summary.length).toBeGreaterThan(200);
    expect(phaseStates(byId("p-009"))).toEqual(["selesai", "aktif", "terkunci"]);
    expect(phaseStates(byId("p-010"))).toEqual(["selesai", "selesai", "aktif"]);
    expect(allPhasesComplete(byId("p-011"))).toBe(true);
    expect(byId("p-013").archived).toBe(true);
    expect(byId("p-009").notulensi.length).toBe(2);
  });

  const OK = { serahTerima: true, ujiAkhir: true, targetVsAktual: true, pelajaran: true };
  it("p-011 can be closed by PM or BD in one step (no sign-off); p-009 cannot", () => {
    const byPm = closeProject(db, pm, "p-011", OK, "Selesai", NOW);
    expect(byPm.ok).toBe(true);
    if (byPm.ok) {
      const p = byPm.value.projects.find((x) => x.id === "p-011")!;
      expect(p.stage).toBe("selesai");
      expect(p.closing?.closedById).toBe("m-pm1");
      expect(p.transitions.at(-1)).toMatchObject({ from: "pengerjaan", to: "selesai" });
    }
    expect(closeProject(db, { memberId: "m-bd1", roles: ["bd"] }, "p-011", OK, "Selesai", NOW).ok).toBe(true);
    expect(closeProject(db, { memberId: "m-at1", roles: ["atasan"] }, "p-011", OK, "Selesai", NOW).ok).toBe(false);
    const r = closeProject(db, pm, "p-009", OK, "Selesai", NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("hasil wajib");
  });

  it("locked phase on p-009 cannot be marked; active phase can", () => {
    const p = byId("p-009");
    const locked = p.phases[2]!.deliverables[0]!;
    const r = markDeliverable(db, pm, "p-009", p.phases[2]!.id, locked.id, "catatan", NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("terkunci");
    const open = p.phases[1]!.deliverables.find((d) => !d.done)!;
    expect(markDeliverable(db, pm, "p-009", p.phases[1]!.id, open.id, "Selesai diuji", NOW).ok).toBe(true);
  });

  it("unmark in phase 1 of p-009 is blocked because phase 2 has a done item", () => {
    const p = byId("p-009");
    const r = unmarkDeliverable(db, pm, "p-009", p.phases[0]!.id, p.phases[0]!.deliverables[0]!.id, NOW);
    expect(r.ok).toBe(false);
  });

  it("a new daily update shows first on the dashboard timeline", () => {
    const r = addUpdate(db, pm, "p-009", "Uji tombol checkout selesai", NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const t = dashboardStats(r.value, NOW).timeline[0]!;
    expect(t.update.body).toBe("Uji tombol checkout selesai");
    expect(t.project.id).toBe("p-009");
  });

  it("report CSVs have headers and one row per item", () => {
    const rep = reportFor(db, "2020-01-01", "2030-12-31");
    const a = activityCsv(db, rep).split("\r\n");
    expect(a[0]).toBe("\uFEFFWaktu,Proyek,Jenis,Rincian,Oleh");
    expect(a.filter((l) => l.length > 0)).toHaveLength(rep.rows.length + 1);
    const p = projectReportCsv(db, rep, new Date("2030-12-31T12:00:00")).split("\r\n");
    expect(p[0]?.startsWith("\uFEFFProyek,Kategori,PIC")).toBe(true);
  });

  it("toCsv quotes newlines", () => {
    expect(toCsv(["a"], [["x\ny"]])).toBe('\uFEFFa\r\n"x\ny"\r\n');
  });
});
