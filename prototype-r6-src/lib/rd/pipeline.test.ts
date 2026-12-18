import { describe, it, expect } from "vitest";
import { makeSeed } from "./seed";
import { filterProjects } from "./domain";
import type { Project } from "./types";
import { PIPELINE_STAGES, hasPipelineAlert, isDitunda, isNoGo, parsePipelineStage, pipelineStageOf, pipelineStats } from "./pipeline";

const NOW = new Date("2026-12-02T09:00:00");
const seed = () => makeSeed(NOW);
const get = (id: string): Project => seed().projects.find((p) => p.id === id)!;

describe("pipeline arrows — r5 seed", () => {
  it("maps steps 1-5 to Inisiasi, 6 to Perencanaan, 7 by phase, closed to Penutupan", () => {
    for (const id of ["p-001", "p-002", "p-003", "p-004", "p-005", "p-006"]) expect(pipelineStageOf(get(id))).toBe("inisiasi");
    expect(pipelineStageOf(get("p-007"))).toBe("perencanaan");
    expect(pipelineStageOf(get("p-008"))).toBe("eksekusi"); // Riset active
    expect(pipelineStageOf(get("p-009"))).toBe("eksekusi"); // Pengerjaan active
    expect(pipelineStageOf(get("p-010"))).toBe("pemantauan"); // Evaluasi (last) active
    expect(pipelineStageOf(get("p-011"))).toBe("pemantauan"); // all phases done, not closed
    expect(pipelineStageOf(get("p-012"))).toBe("penutupan");
    expect(pipelineStageOf(get("p-013"))).toBe("penutupan"); // archived
    expect(isNoGo(get("p-014"))).toBe(true);
    expect(pipelineStageOf(get("p-014"))).toBeNull();
    expect(isDitunda(get("p-015"))).toBe(true);
    expect(pipelineStageOf(get("p-015"))).toBeNull();
  });

  it("counts: every arrow > 0, ideMasuk = all projects", () => {
    const db = seed();
    const stats = pipelineStats(db.projects);
    expect(stats.ideMasuk).toBe(15);
    expect(stats.ideMasuk).toBe(db.projects.length);
    expect(Object.fromEntries(stats.stages.map((s) => [s.stage, s.count]))).toEqual({
      inisiasi: 6,
      perencanaan: 1,
      eksekusi: 2,
      pemantauan: 2,
      penutupan: 2,
    });
    expect(stats.noGo).toBe(1);
    expect(stats.ditunda).toBe(1);
    expect(stats.stages.every((s) => s.count > 0)).toBe(true);
    const eks = stats.stages.find((s) => s.stage === "eksekusi")!;
    expect(eks.alertCount).toBe(2); // p-008 RAG merah, p-009 open escalation
    expect(hasPipelineAlert(get("p-010"))).toBe(false);
  });

  it("is exclusive: every project in exactly one bucket", () => {
    const db = seed();
    const stats = pipelineStats(db.projects);
    const inArrows = stats.stages.flatMap((s) => s.ids);
    expect(new Set(inArrows).size).toBe(inArrows.length);
    expect(inArrows.length + stats.noGo + stats.ditunda).toBe(db.projects.length);
    expect(PIPELINE_STAGES).toHaveLength(5);
  });

  it("filtered list length equals each arrow count", () => {
    const db = seed();
    for (const s of pipelineStats(db.projects).stages) {
      const list = filterProjects(db, { q: "", category: "", prdStatus: "", gate: "semua", archived: false, pipeline: s.stage });
      expect(list.map((p) => p.id).sort()).toEqual([...s.ids].sort());
    }
  });

  it("parses tahap query values", () => {
    expect(parsePipelineStage("pemantauan")).toBe("pemantauan");
    expect(parsePipelineStage("pengerjaan")).toBe("");
    expect(parsePipelineStage(null)).toBe("");
  });
});
