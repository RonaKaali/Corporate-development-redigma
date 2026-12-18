import { describe, it, expect } from "vitest";
import { emptyDb, makeSeed } from "./seed";
import { activityCsv, projectReportCsv, reportFor, toCsv } from "./domain";
import { pipelineStats } from "./pipeline";

const NOW = new Date("2026-12-02T09:00:00");

describe("r6 starts empty", () => {
  it("emptyDb has members, 0 projects, and all arrow counts 0", () => {
    const db = emptyDb();
    expect(db.version).toBe(1);
    expect(db.members.length).toBeGreaterThan(0);
    expect(db.projects).toEqual([]);
    const stats = pipelineStats(db.projects);
    expect(stats.ideMasuk).toBe(0);
    expect(stats.noGo).toBe(0);
    expect(stats.ditunda).toBe(0);
    expect(Object.fromEntries(stats.stages.map((s) => [s.stage, s.count]))).toEqual({
      inisiasi: 0,
      perencanaan: 0,
      eksekusi: 0,
      pemantauan: 0,
      penutupan: 0,
    });
    expect(stats.stages.every((s) => s.alertCount === 0)).toBe(true);
  });

  it("emptyDb members match the sample roster", () => {
    const empty = emptyDb();
    const seed = makeSeed(NOW);
    expect(empty.members.map((m) => m.id)).toEqual(seed.members.map((m) => m.id));
    expect(seed.projects).toHaveLength(15);
  });

  it("CSV export with 0 rows is header-only (no NaN)", () => {
    const db = emptyDb();
    const report = reportFor(db, "2026-11-01", "2026-12-02");
    expect(report.projects).toEqual([]);
    expect(report.rows).toEqual([]);
    expect(report.summary).toEqual({
      activeProjects: 0,
      finished: 0,
      stopped: 0,
      late: 0,
      updates: 0,
      deliverablesDone: 0,
    });
    const ringkasan = projectReportCsv(db, report, NOW);
    const aktivitas = activityCsv(db, report);
    expect(ringkasan.startsWith("\uFEFF")).toBe(true);
    expect(aktivitas.startsWith("\uFEFF")).toBe(true);
    const rLines = ringkasan.replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    const aLines = aktivitas.replace(/^\uFEFF/, "").trimEnd().split("\r\n");
    expect(rLines).toHaveLength(1);
    expect(aLines).toHaveLength(1);
    expect(rLines[0]).toContain("Proyek");
    expect(aLines[0]).toBe("Waktu,Proyek,Jenis,Rincian,Oleh");
    expect(ringkasan).not.toMatch(/NaN|undefined/);
    expect(aktivitas).not.toMatch(/NaN|undefined/);
    expect(toCsv(["A", "B"], [])).toBe("\uFEFFA,B\r\n");
  });
});
