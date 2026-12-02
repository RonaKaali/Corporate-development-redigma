import { describe, expect, it } from "vitest";
import { computeRag, todayWib } from "./rag";
import type { ConfigRag } from "./types";

const config: ConfigRag = {
  hijau: { maxLateDays: 7, maxCostPct: 100 },
  kuning: { maxLateDays: 14, maxCostPct: 110 },
  openEscalationIsRed: true,
};
const base = { tasks: [], plannedRp: 0, actualRp: 0, openEscalations: 0, override: null, today: "2026-12-02" };

describe("computeRag", () => {
  it("is hijau with no tasks and no plan", () => {
    expect(computeRag(base, config)).toEqual({
      computed: "hijau",
      override: null,
      overrideReason: null,
      effective: "hijau",
      lateDays: 0,
      costPct: null,
      reasons: [],
    });
  });

  it("takes the worst late open task and ignores done ones", () => {
    const tasks = [
      { dueOn: "2026-11-20", status: "selesai" as const },
      { dueOn: "2026-11-24", status: "jalan" as const },
      { dueOn: null, status: "belum" as const },
    ];
    const view = computeRag({ ...base, tasks }, config);
    expect(view.lateDays).toBe(8);
    expect(view.computed).toBe("kuning");
    expect(view.reasons).toEqual(["terlambat 8 hari"]);
  });

  it("uses lateDays boundaries 7, 14, 15", () => {
    const at = (due: string) => computeRag({ ...base, tasks: [{ dueOn: due, status: "belum" }] }, config).computed;
    expect(at("2026-11-25")).toBe("hijau");
    expect(at("2026-11-18")).toBe("kuning");
    expect(at("2026-11-17")).toBe("merah");
  });

  it("uses costPct boundaries 100, 110", () => {
    const at = (actualRp: number) => computeRag({ ...base, plannedRp: 1000, actualRp }, config);
    expect(at(1000).computed).toBe("hijau");
    expect(at(1100).computed).toBe("kuning");
    expect(at(1101).computed).toBe("merah");
    expect(at(1101).costPct).toBe(110.1);
    expect(at(1101).reasons).toEqual(["biaya 110.1% dari rencana"]);
  });

  it("open escalation is merah when configured, override wins for effective", () => {
    const view = computeRag(
      { ...base, openEscalations: 1, override: { color: "kuning", reason: "sudah ditangani" } },
      config,
    );
    expect(view.computed).toBe("merah");
    expect(view.reasons).toEqual(["ada 1 eskalasi terbuka"]);
    expect(view.effective).toBe("kuning");
    expect(view.overrideReason).toBe("sudah ditangani");
    expect(computeRag({ ...base, openEscalations: 1 }, { ...config, openEscalationIsRed: false }).computed).toBe("hijau");
  });

  it("todayWib uses UTC+7 calendar", () => {
    expect(todayWib(new Date("2026-12-01T17:30:00Z"))).toBe("2026-12-02");
    expect(todayWib(new Date("2026-12-01T16:59:00Z"))).toBe("2026-12-01");
  });
});
