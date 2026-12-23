import { describe, expect, it } from "vitest";
import { calendarEvents, isWeeklyDay, monthGrid, reminders, shiftMonth } from "./calendar";
import { emptyWorkplan, normalizeWorkplan, relativeDays } from "./workplan";
import type { IdeaSummary, ProjectWorkplan } from "./types";

const TODAY = "2026-12-23";
const idea = (over: Partial<IdeaSummary>, wp: Partial<ProjectWorkplan> = {}): IdeaSummary =>
  ({ id: "p1", title: "Motion Craft", currentStage: "pelaksanaan", status: "aktif", onHold: false, workplan: { ...emptyWorkplan(), ...wp }, ...over }) as unknown as IdeaSummary;
const meeting = (over = {}) => ({ id: "m1", on: "2026-12-22", title: "Kick off", participants: "", notes: "Bahas alur", followUp: "", nextOn: "2026-12-29", by: "", ...over });

describe("kalender proyek", () => {
  it("jadwal update = 7 hari setelah update terakhir", () => {
    const ev = calendarEvents([idea({}, { updates: [{ id: "u", on: "2026-12-20", note: "Web jadi", by: "Mojo" }] })], TODAY);
    expect(ev.find((e) => e.kind === "jadwal_update")).toMatchObject({ on: "2026-12-27", overdue: false });
    expect(ev.find((e) => e.kind === "update")).toMatchObject({ on: "2026-12-20", text: "Web jadi" });
  });

  it("update yang telat menempel di hari ini; proyek hold, selesai, dan tahap awal tidak ditagih", () => {
    expect(calendarEvents([idea({})], TODAY)[0]).toMatchObject({ kind: "jadwal_update", on: TODAY, overdue: true });
    expect(calendarEvents([idea({ onHold: true }), idea({ status: "selesai" }), idea({ currentStage: "saring" })], TODAY)).toEqual([]);
  });

  it("meeting dan jadwal berikutnya muncul; jadwal hilang bila notulensinya sudah ada", () => {
    const on = (meetings: ReturnType<typeof meeting>[]) => calendarEvents([idea({ onHold: true }, { meetings })], TODAY).filter((e) => e.kind === "meeting").map((e) => e.on);
    expect(on([meeting()])).toEqual(["2026-12-22", "2026-12-29"]);
    expect(on([meeting(), meeting({ id: "m2", on: "2026-12-29", nextOn: null })])).toEqual(["2026-12-22", "2026-12-29"]);
  });

  it("pengingat: yang lewat dulu, lalu 14 hari ke depan, tanpa rekap lama", () => {
    const ev = calendarEvents([idea({ targetOn: "2026-12-10" }, { updates: [{ id: "u", on: "2026-12-22", note: "x", by: "" }] }), idea({ id: "p2", title: "UNISA", targetOn: "2027-03-01" })], TODAY);
    expect(reminders(ev, TODAY).map((e) => [e.kind, e.ideaId, e.overdue])).toEqual([["target", "p1", true], ["jadwal_update", "p2", true], ["jadwal_update", "p1", false]]);
  });

  it("kotak bulan mulai Senin dan lengkap per minggu", () => {
    const g = monthGrid("2026-12");
    expect([g[0], g.at(-1), g.length]).toEqual(["2026-11-30", "2027-01-03", 35]);
    expect([shiftMonth("2026-12", 1), shiftMonth("2026-01", -1)]).toEqual(["2027-01", "2025-12"]);
    expect([isWeeklyDay("2026-12-24"), isWeeklyDay("2026-12-23")]).toEqual([true, false]);
  });
});

describe("notulensi per proyek", () => {
  it("dirapikan saat disimpan; entri tanpa tanggal atau isi dibuang", () => {
    const wp = normalizeWorkplan({ meetings: [meeting({ notes: "  isi  " }), meeting({ on: "" }), meeting({ notes: " " }), "rusak"] });
    expect(wp.meetings).toEqual([meeting({ notes: "isi" })]);
  });

  it("jarak hari dibaca wajar", () => {
    expect(["2026-12-23", "2026-12-22", "2026-12-18", "2026-12-24", "2026-12-26"].map((d) => relativeDays(d, TODAY))).toEqual(["hari ini", "kemarin", "5 hari lalu", "besok", "3 hari lagi"]);
  });
});
