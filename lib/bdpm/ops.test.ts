import { describe, expect, it } from "vitest";
import { actionHref, attentionActions, attentionItems, buildTimeline, groupAttention, isStale, picWorkload, splitPicNames, stepIndexOf, weeklySummaryText } from "./ops";
import { emptyWorkplan } from "./workplan";
import type { IdeaSummary } from "./types";

function idea(over: Partial<IdeaSummary>): IdeaSummary {
  return {
    id: "x", title: "X", proposerName: "P", currentStage: "pelaksanaan", status: "aktif",
    bdId: "b", pmId: null, atasanId: "a", rag: null, updatedAt: "2026-12-01", createdAt: "2026-12-01",
    workplan: { ...emptyWorkplan(), updates: [{ id: "u", on: "2026-12-20", note: "n", by: "b" }] },
    ...over,
  };
}

const TODAY = "2026-12-22";

describe("operasional", () => {
  it("lima langkah: tahap rinci dipetakan ke 0–4, tidak dilanjutkan -1", () => {
    expect(stepIndexOf("wawancara")).toBe(0);
    expect(stepIndexOf("keputusan")).toBe(1);
    expect(stepIndexOf("perencanaan")).toBe(2);
    expect(stepIndexOf("pelaksanaan")).toBe(3);
    expect(stepIndexOf("selesai")).toBe(4);
    expect(stepIndexOf("tidak_dilanjutkan")).toBe(-1);
  });

  it("perlu perhatian: terlambat paling atas, hold tanpa alasan, tanpa PIC, tidak dihitung bila selesai", () => {
    const items = attentionItems(
      [
        idea({ id: "a", title: "A", targetOn: "2026-12-25", picName: "Mojo" }),
        idea({ id: "b", title: "B", targetOn: "2026-12-20", picName: "Mojo" }),
        idea({ id: "c", title: "C", onHold: true }),
        idea({ id: "d", title: "D", picName: null }),
        idea({ id: "e", title: "E", status: "selesai", targetOn: "2026-01-01" }),
      ],
      TODAY,
    );
    expect(items[0]).toMatchObject({ ideaId: "b", kind: "terlambat" });
    expect(items.map((i) => i.kind)).toEqual(
      expect.arrayContaining(["deadline_dekat", "hold_tanpa_alasan", "tanpa_pic"]),
    );
    expect(items.some((i) => i.ideaId === "e")).toBe(false);
  });

  it("ide yang belum dikerjakan tidak dikejar update; catatan dikelompokkan per proyek", () => {
    const noUpdate = { ...emptyWorkplan() };
    expect(isStale(idea({ currentStage: "wawancara", workplan: noUpdate }), TODAY)).toBe(false);
    expect(isStale(idea({ currentStage: "pelaksanaan", workplan: noUpdate }), TODAY)).toBe(true);
    expect(isStale(idea({ currentStage: "pelaksanaan", workplan: noUpdate, onHold: true }), TODAY)).toBe(false);
    const grouped = groupAttention(attentionItems([idea({ id: "z", title: "Z", picName: null, targetOn: "2026-12-01", workplan: noUpdate })], TODAY));
    expect(grouped).toHaveLength(1);
    expect(grouped[0].severity).toBe("tinggi");
    expect(grouped[0].labels.length).toBeGreaterThanOrEqual(3);
  });

  it("beban PIC memecah nama gabungan", () => {
    expect(splitPicNames("Hilal & Mojo")).toEqual(["Hilal", "Mojo"]);
    const rows = picWorkload(
      [idea({ id: "1", picName: "Hilal & Mojo", progressPct: 80 }), idea({ id: "2", picName: "mojo", onHold: true, progressPct: 40 })],
      TODAY,
    );
    expect(rows[0]).toMatchObject({ name: "Mojo", active: 1, hold: 1, avgProgress: 60 });
    expect(rows[1]).toMatchObject({ name: "Hilal", active: 1, hold: 0 });
  });

  it("timeline: posisi batang dan proyek terlambat", () => {
    const t = buildTimeline(
      [
        idea({ id: "1", startsOn: "2026-12-01", targetOn: "2026-12-11" }),
        idea({ id: "2", startsOn: "2026-12-11", targetOn: "2026-12-31" }),
        idea({ id: "3" }),
      ],
      TODAY,
    )!;
    expect(t.start).toBe("2026-12-01");
    expect(t.end).toBe("2026-12-31");
    expect(t.rows).toHaveLength(2);
    expect(t.rows[0]).toMatchObject({ left: 0, late: true });
    expect(Math.round(t.rows[1].left)).toBe(33);
    expect(t.months).toEqual([{ date: "2026-12-01", pct: 0, label: "Des 2026" }]);
    expect(t.weeks.map((w) => w.date)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
    expect(buildTimeline([idea({})], TODAY)).toBeNull();
    const multi = buildTimeline([idea({ id: "4", startsOn: "2026-11-10", targetOn: "2027-01-15" })], TODAY)!;
    expect([multi.start, multi.end]).toEqual(["2026-11-01", "2027-01-31"]);
    expect(multi.months.map((m) => m.label)).toEqual(["Nov 2026", "Des 2026", "Jan 2027"]);
  });

  it("ringkasan weekly berisi proyek, keputusan rapat hari itu, dan proyek selesai", () => {
    const text = weeklySummaryText(
      [
        idea({
          id: "1", title: "Motion Craft", onHold: true, picName: "Mojo",
          workplan: {
            ...emptyWorkplan(), holdReason: "Fokus UNISA",
            decisions: [{ id: "d", on: "2026-12-24", decision: "hold", note: "tunggu UNISA", by: "Atasan" }],
          },
        }),
        idea({ id: "2", title: "Susu Kuda", status: "selesai", currentStage: "selesai" }),
      ],
      "2026-12-24",
      TODAY,
    );
    expect(text).toContain("*Motion Craft* — Pelaksanaan");
    expect(text).toContain("HOLD");
    expect(text).toContain("Alasan hold: Fokus UNISA");
    expect(text).toContain("Keputusan: Hold — tunggu UNISA");
    expect(text).toContain("Selesai (sudah dipakai user): Susu Kuda");
  });
});

describe("tombol perlu tindakan", () => {
  it("tiap jenis catatan punya tombol, label ganda dibuang", () => {
    const acts = attentionActions(["follow_up", "terlambat", "tanpa_pic", "kejelasan_kurang"]);
    expect(acts.map((a) => a.label)).toEqual(["Tulis update", "Ubah target", "Tunjuk PIC", "Jawab kejelasan"]);
  });
  it("alamat tombol membuka tab & bagian yang tepat", () => {
    const [hold] = attentionActions(["hold_tanpa_alasan"]);
    const [pantau] = attentionActions(["lewat_pantau"]);
    const [telat] = attentionActions(["terlambat"]);
    if (hold.kind !== "open" || pantau.kind !== "open" || telat.kind !== "open") throw new Error("harus open");
    expect(actionHref("id1", hold)).toBe("/bdpm/proyek/id1?fokus=wp-hold");
    expect(actionHref("id1", pantau)).toBe("/bdpm/proyek/id1?tab=kerja&fokus=wp-handover");
    expect(actionHref("id1", telat)).toBe("/bdpm/proyek/id1?edit=1");
  });
  it("kelompok perhatian menyimpan jenisnya", () => {
    const grouped = groupAttention([
      { ideaId: "a", title: "A", kind: "follow_up", label: "x", severity: "sedang" },
      { ideaId: "a", title: "A", kind: "tanpa_pic", label: "y", severity: "tinggi" },
    ]);
    expect(grouped[0]).toMatchObject({ severity: "tinggi", kinds: ["follow_up", "tanpa_pic"] });
  });
});

describe("temuan cek tombol 29 Des 2026 (ops)", () => {
  it("ringkasan WA memuat keputusan yang dicatat hari Senin setelah rapat", () => {
    const text = weeklySummaryText(
      [idea({ id: "1", workplan: { ...emptyWorkplan(), decisions: [{ id: "d", on: "2026-12-28", decision: "lanjut", note: "kejar demo", by: "A" }] } })],
      "2026-12-24", "2026-12-29",
    );
    expect(text).toContain("Keputusan: Lanjut — kejar demo");
  });
});
