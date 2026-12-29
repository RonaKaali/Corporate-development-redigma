import { describe, expect, it } from "vitest";
import { addStep, clarityMissing, currentStepIndex, daysBetween, emptyHandover, emptyWorkplan, formatRupiah, githubCommitsUrl, handoverStatus, moveStep, needsFollowUp, nextWeeklyMeeting, normalizeWorkplan, removeStep, stepState, toggleStep, todayWib, workflowProgress, handoverMissing, decisionsForMeeting, changeHold } from "./workplan";
import { progressValue } from "./tracker";
import type { IdeaSummary, WorkplanStep } from "./types";

const s = (title: string, done = false): WorkplanStep => ({ id: title, title, done, doneOn: done ? "2026-12-01" : null });
const FLOW = [s("Observasi kompetitor", true), s("Duplikat video"), s("UI/UX"), s("Penentuan harga")];

describe("alur kerja berurutan", () => {
  it("langkah sekarang = langkah belum selesai pertama; sisanya terkunci", () => {
    expect(currentStepIndex(FLOW)).toBe(1);
    expect(FLOW.map((_, i) => stepState(FLOW, i))).toEqual(["selesai", "sekarang", "terkunci", "terkunci"]);
  });

  it("tidak boleh lompat: langkah terkunci tidak bisa dicentang", () => {
    expect(toggleStep(FLOW, 2, "2026-12-22")).toBeNull();
    expect(toggleStep(FLOW, 3, "2026-12-22")).toBeNull();
  });

  it("centang langkah sekarang mencatat tanggal; batal hanya untuk langkah selesai terakhir", () => {
    const next = toggleStep(FLOW, 1, "2026-12-22T10:00:00Z")!;
    expect(next[1]).toMatchObject({ done: true, doneOn: "2026-12-22" });
    expect(toggleStep(next, 0, "2026-12-22")).toBeNull();
    const undone = toggleStep(next, 1, "2026-12-22")!;
    expect(undone[1]).toMatchObject({ done: false, doneOn: null });
  });

  it("geser/hapus hanya untuk langkah yang belum selesai", () => {
    expect(moveStep(FLOW, 1, -1)).toBeNull();
    expect(moveStep(FLOW, 2, -1)!.map((x) => x.title)).toEqual(["Observasi kompetitor", "UI/UX", "Duplikat video", "Penentuan harga"]);
    expect(removeStep(FLOW, 0)).toBeNull();
    expect(removeStep(FLOW, 3)).toHaveLength(3);
    expect(addStep(FLOW, "   ", "x")).toBeNull();
    expect(addStep(FLOW, "Produk demo", "x")!.at(-1)).toMatchObject({ title: "Produk demo", done: false });
  });

  it("progress alur kerja; dipakai tracker bila progress manual kosong", () => {
    expect(workflowProgress([])).toBeNull();
    expect(workflowProgress(FLOW)).toBe(25);
    const idea = { progressPct: null, workplan: { ...emptyWorkplan(), steps: FLOW } } as unknown as IdeaSummary;
    expect(progressValue(idea)).toBe(25);
    expect(progressValue({ ...idea, progressPct: 60 })).toBe(60);
  });
});

describe("normalizeWorkplan", () => {
  it("data kosong/rusak jadi workplan kosong lengkap", () => {
    expect(normalizeWorkplan(null)).toEqual(emptyWorkplan());
    expect(normalizeWorkplan("rusak")).toEqual(emptyWorkplan());
    expect(normalizeWorkplan({ budgetRp: -5, people: [{ division: "", name: "" }], steps: [{ title: "" }] })).toEqual(emptyWorkplan());
  });

  it("langkah selesai setelah langkah terbuka dibatalkan supaya urutan tetap benar", () => {
    const wp = normalizeWorkplan({ steps: [s("A"), s("B", true)] });
    expect(wp.steps.map((x) => x.done)).toEqual([false, false]);
  });
});

describe("kejelasan, follow-up, serah terima", () => {
  it("pertanyaan kejelasan yang kosong terdaftar", () => {
    expect(clarityMissing({ objective: "x", source: "", provenElsewhere: " ", userNeed: "y" })).toHaveLength(2);
  });

  it("perlu follow-up bila tidak ada update > 7 hari", () => {
    const wp = { ...emptyWorkplan(), updates: [{ id: "1", on: "2026-12-14", note: "x", by: "a" }] };
    expect(needsFollowUp(wp, "2026-12-21")).toBe(false);
    expect(needsFollowUp(wp, "2026-12-22")).toBe(true);
    expect(needsFollowUp(emptyWorkplan(), "2026-12-22")).toBe(true);
  });

  it("weekly Kamis 12.00–13.00 WIB", () => {
    // Senin 22 Des 2026 09.00 WIB
    expect(nextWeeklyMeeting(new Date("2026-12-22T02:00:00Z"))).toBe("2026-12-24");
    // Kamis 24 Des 12.30 WIB -> hari ini
    expect(nextWeeklyMeeting(new Date("2026-12-24T05:30:00Z"))).toBe("2026-12-24");
    // Kamis 24 Des 13.30 WIB -> Kamis depan
    expect(nextWeeklyMeeting(new Date("2026-12-24T06:30:00Z"))).toBe("2026-12-31");
    expect(todayWib(new Date("2026-12-21T18:00:00Z"))).toBe("2026-12-22");
  });

  it("status serah terima: selesai = dipakai user + maintenance ke Data IT", () => {
    expect(handoverStatus(emptyHandover(), "2026-12-22")).toBe("belum_demo");
    expect(handoverStatus({ ...emptyHandover(), demoToUserOn: "2026-12-14" }, "2026-12-22")).toBe("dipantau");
    expect(handoverStatus({ ...emptyHandover(), demoToUserOn: "2026-12-01" }, "2026-12-22")).toBe("lewat_pantau");
    expect(
      handoverStatus({ ...emptyHandover(), demoToUserOn: "2026-12-01", usedByUser: true, maintenanceToDataIt: true }, "2026-12-22"),
    ).toBe("siap_tutup");
    expect(daysBetween("2026-12-14", "2026-12-22")).toBe(8);
  });

  it("link commit GitHub hanya untuk URL repo GitHub", () => {
    expect(githubCommitsUrl("https://github.com/REDIGMA-Team/redigma-bdpm-tracker")).toBe(
      "https://github.com/REDIGMA-Team/redigma-bdpm-tracker/commits",
    );
    expect(githubCommitsUrl("https://github.com/a/b.git")).toBe("https://github.com/a/b/commits");
    expect(githubCommitsUrl("javascript:alert(1)")).toBeNull();
    expect(githubCommitsUrl("https://evil.com/a/b")).toBeNull();
  });

  it("format rupiah", () => {
    expect(formatRupiah(1500000)).toBe("Rp 1.500.000");
    expect(formatRupiah(null)).toBe("—");
  });
});

describe("temuan cek tombol 29 Des 2026", () => {
  const TODAY = "2026-12-29";
  const wpWith = (on: string) => ({ ...emptyWorkplan(), updates: [{ id: "u", on, note: "x", by: "y" }] });

  it("update bertanggal ke depan tidak dihitung sebagai update baru", () => {
    expect(needsFollowUp(wpWith("2027-03-01"), TODAY)).toBe(true);
    expect(needsFollowUp(wpWith("2026-12-28"), TODAY)).toBe(false);
  });

  it("handoverMissing menyebut syarat serah terima yang belum ada", () => {
    const h = emptyWorkplan().handover;
    expect(handoverMissing(h)).toEqual(["handover.used_by_user", "handover.maintenance_to_data_it"]);
    expect(handoverMissing({ ...h, usedByUser: true })).toEqual(["handover.maintenance_to_data_it"]);
    expect(handoverMissing({ ...h, usedByUser: true, maintenanceToDataIt: true })).toEqual([]);
  });

  it("keputusan yang dicatat setelah rapat ikut rapat itu sampai sebelum Kamis berikutnya", () => {
    const d = (id: string, on: string) => ({ id, on, decision: "lanjut" as const, note: "", by: "" });
    const all = [d("sebelum", "2026-12-23"), d("kamis", "2026-12-24"), d("senin", "2026-12-28"), d("depan", "2026-12-31")];
    expect(decisionsForMeeting(all, "2026-12-24").map((x) => x.id)).toEqual(["kamis", "senin"]);
  });

  it("changeHold mencatat keputusan ke riwayat, dari mana pun hold diubah", () => {
    const held = changeHold(emptyWorkplan(), { hold: true, wasHold: false, reason: "Fokus UNISA", by: "Atasan", today: TODAY, id: "k1" });
    expect(held).toMatchObject({ holdReason: "Fokus UNISA", holdDecidedBy: "Atasan", holdSince: TODAY });
    expect(held.decisions).toEqual([{ id: "k1", on: TODAY, decision: "hold", note: "Fokus UNISA", by: "Atasan" }]);
    const again = changeHold(held, { hold: true, wasHold: true, reason: "Alasan baru", by: "Atasan", today: "2026-12-30", id: "k2" });
    expect(again.holdSince).toBe(TODAY);
    const back = changeHold(again, { hold: false, wasHold: true, reason: "", by: "", today: "2026-12-31", id: "k3" });
    expect(back).toMatchObject({ holdReason: "", holdDecidedBy: "", holdSince: null });
    expect(back.decisions.map((x) => x.decision)).toEqual(["hold", "hold", "lanjut"]);
  });
});
