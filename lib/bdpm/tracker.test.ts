import { describe, expect, it } from "vitest";
import { filterTrackerIdeas,
  PROJECT_STEPS, formatTanggalId, progressValue, trackerPicOptions } from "./tracker";
import { PRIORITY_LABELS, PROJECT_KIND_LABELS } from "./labels";
import { BDPM_NAV } from "./nav";
import type { IdeaSummary } from "./types";

function idea(partial: Partial<IdeaSummary>): IdeaSummary {
  return {
    id: "x", title: "Proyek", proposerName: "Pengusul", currentStage: "pelaksanaan",
    status: "aktif", bdId: "bd", pmId: null, atasanId: "atasan", rag: null,
    updatedAt: "2026-12-18T00:00:00Z", createdAt: "2026-12-18T00:00:00Z",
    ...partial,
  };
}

const IDEAS: IdeaSummary[] = [
  idea({ id: "1", title: "Motion Craft", picName: "Mojo", onHold: true, progressPct: 80 }),
  idea({ id: "2", title: "UNISA", picName: "Hilal & Mojo", currentStage: "pemantauan", progressPct: 80 }),
  idea({ id: "3", title: "Susu Kuda", picName: "Rifqi", currentStage: "selesai", status: "selesai", progressPct: 100 }),
];

describe("tracker proyek", () => {
  it("filter hold hanya menampilkan proyek hold", () => {
    expect(filterTrackerIdeas(IDEAS, { status: "hold" }).map((i) => i.id)).toEqual(["1"]);
  });

  it("filter PIC, tahap, dan pencarian teks", () => {
    expect(filterTrackerIdeas(IDEAS, { pic: "Rifqi" }).map((i) => i.id)).toEqual(["3"]);
    expect(filterTrackerIdeas(IDEAS, { stage: "pemantauan" }).map((i) => i.id)).toEqual(["2"]);
    expect(filterTrackerIdeas(IDEAS, { query: "motion" }).map((i) => i.id)).toEqual(["1"]);
    expect(filterTrackerIdeas(IDEAS, { query: "hilal" }).map((i) => i.id)).toEqual(["2"]);
  });

  it("opsi PIC unik terurut", () => {
    expect(trackerPicOptions(IDEAS)).toEqual(["Hilal", "Mojo", "Rifqi"]);
  });

  it("progress dijepit dan kosong tetap null", () => {
    expect(progressValue(idea({ progressPct: 140 }))).toBe(100);
    expect(progressValue(idea({ progressPct: -5 }))).toBe(0);
    expect(progressValue(idea({ progressPct: null }))).toBeNull();
    expect(progressValue(idea({}))).toBeNull();
  });

  it("tanggal Indonesia ringkas; kosong tampil —", () => {
    expect(formatTanggalId("2026-12-18")).toContain("18");
    expect(formatTanggalId("2026-12-18")).toContain("2026");
    expect(formatTanggalId(null)).toBe("—");
    expect(formatTanggalId(undefined)).toBe("—");
    expect(formatTanggalId("bukan-tanggal")).toBe("—");
  });

  it("label objective Indonesia lengkap", () => {
    expect(PROJECT_KIND_LABELS).toEqual({
      produk_jualan: "Produk jualan",
      alat_internal: "Alat internal",
      sistem: "Sistem",
      sop: "SOP",
    });
    expect(PRIORITY_LABELS).toEqual({ tinggi: "Tinggi", sedang: "Sedang", rendah: "Rendah" });
  });

  it("lima langkah memetakan tahap dan memfilter tracker", () => {
    expect(PROJECT_STEPS).toHaveLength(5);
    expect(PROJECT_STEPS[0].stages).toContain("wawancara");
    expect(PROJECT_STEPS[4].stages).toContain("selesai");
    const rows = filterTrackerIdeas(
      [idea({ currentStage: "pelaksanaan" }), idea({ currentStage: "wawancara" })],
      { stages: PROJECT_STEPS[3].stages },
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].currentStage).toBe("pelaksanaan");
  });

  it("nav memuat Weekly", () => {
    expect(BDPM_NAV.map((i) => i.href)).toContain("/bdpm/weekly");
  });
});

describe("saringan per orang", () => {
  const two = [
    { ...IDEAS[0], id: "x", picName: "Hilal & Mojo" },
    { ...IDEAS[0], id: "y", picName: "mojo" },
    { ...IDEAS[0], id: "z", picName: "Rifqi" },
  ];
  it("pilihan berisi nama orang satu per satu, dan proyek berdua ikut tersaring", () => {
    expect(trackerPicOptions(two)).toEqual(["Hilal", "Mojo", "Rifqi"]);
    expect(filterTrackerIdeas(two, { pic: "Mojo" }).map((i) => i.id)).toEqual(["x", "y"]);
  });
});
