import { describe, expect, it } from "vitest";
import { buildMyWork, dueText, reminderText } from "./my-work";
import { parseFollowUp, parseFollowUpPatch, parseStop } from "./validate";
import { agendaMeeting, changeHold, emptyWorkplan, normalizeWorkplan, pendingStop, updateExtras, weeklyProgress } from "./workplan";
import type { Actor, FollowUp, IdeaSummary, ProjectWorkplan } from "./types";

const TODAY = "2026-12-30"; // Rabu
const HILAL: Actor = { userId: "h", email: "h@x", displayName: "Hilal (Rona Fatahilah)", roles: ["bd", "pm", "atasan"] };
const MOJO: Actor = { userId: "m", email: "m@x", displayName: "Mojo (Dedy Agus)", roles: ["bd", "pm"] };

const plan = (over: Partial<ProjectWorkplan> = {}): ProjectWorkplan => ({ ...emptyWorkplan(), ...over });
const idea = (over: Partial<IdeaSummary>): IdeaSummary => ({
  id: "x", title: "X", proposerName: "P", currentStage: "pelaksanaan", status: "aktif", bdId: "h", pmId: "h", atasanId: "h",
  rag: null, updatedAt: "2026-12-01", createdAt: "2026-12-01", picName: "Mojo", workplan: plan(), ...over,
});
const task = (over: Partial<FollowUp>): FollowUp => ({
  id: "t", ideaId: "x", meetingOn: "2026-12-24", title: "Kirim contoh", ownerId: "m", dueOn: "2026-12-31", status: "terbuka",
  doneOn: null, createdBy: "h", createdAt: "2026-12-24T06:00:00Z", ...over,
});
const stop = { id: "s1", on: "2026-12-24", decision: "stop" as const, note: "Biaya besar", by: "Mojo" };
const none = { tasks: [], scopeChanges: [] };

describe("usul stop", () => {
  it("tetap ditagih sampai atasan menjawab; jawaban bukan atasan tidak dihitung", () => {
    const wp = plan({ decisions: [stop] });
    const change = { hold: false, wasHold: false, reason: "", by: "x", today: TODAY, id: "k" };
    expect(pendingStop(changeHold(wp, change).decisions)?.id).toBe("s1");
    const answered = changeHold(wp, { ...change, byAtasan: true });
    expect(pendingStop(answered.decisions)).toBeNull();
    // Tidak hilang saat disimpan dan dibaca lagi.
    expect(pendingStop(normalizeWorkplan(JSON.parse(JSON.stringify(answered))).decisions)).toBeNull();
    expect(pendingStop([...answered.decisions, { ...stop, id: "s2" }])?.id).toBe("s2");
  });
});

describe("isi Weekly dari update", () => {
  it("agenda: Kamis memakai hari itu, selain Kamis memakai Kamis berikutnya", () => {
    expect(agendaMeeting("2026-12-30")).toBe("2026-12-31");
    expect(agendaMeeting("2026-12-31")).toBe("2026-12-31");
    expect(agendaMeeting("2027-01-01")).toBe("2027-01-07");
  });

  it("mengambil update seminggu terakhir, dengan rencana dan kendala dari yang terbaru", () => {
    const wp = plan({
      updates: [
        { id: "1", on: "2026-12-10", note: "lama", by: "M", blocker: "lama" },
        { id: "2", on: "2026-12-26", note: "tengah", by: "M" },
        { id: "3", on: "2026-12-29", note: "baru", by: "M", ...updateExtras(" uji user ", " ") },
      ],
    });
    const week = weeklyProgress(normalizeWorkplan(wp), "2026-12-31");
    expect(week.done.map((u) => u.note)).toEqual(["baru", "tengah"]);
    expect(week).toMatchObject({ next: "uji user", blocker: "" });
  });
});

describe("Tugasku", () => {
  const ideas = [
    idea({ id: "x", workplan: plan({ decisions: [stop] }) }),
    idea({ id: "y", title: "Y", picName: "Hilal", workplan: plan({ updates: [{ id: "u", on: "2026-12-29", note: "n", by: "H" }] }) }),
    idea({ id: "z", title: "Z", status: "selesai", currentStage: "selesai" }),
  ];
  const followUps = [task({}), task({ id: "t2", ownerId: "h" }), task({ id: "t3", status: "selesai" }), task({ id: "t4", ideaId: "z" }), task({ id: "t5", ideaId: null, dueOn: "2026-12-29" })];
  const build = (actor: Actor) => buildMyWork({ actor, ideas, escalations: [], followUps, work: none, today: TODAY });

  it("tiap orang hanya melihat yang ditunggu darinya", () => {
    const mojo = build(MOJO);
    expect(mojo.decisions).toEqual([]);
    expect(mojo.todos.map((t) => t.key)).toEqual(["t5", "t"]);
    expect(mojo.updates.map((u) => u.idea.id)).toEqual(["x"]);
    const hilal = build(HILAL);
    expect(hilal.decisions).toMatchObject([{ kind: "stop", text: "Biaya besar" }]);
    expect(hilal.todos.map((t) => t.key)).toEqual(["t2"]);
    expect(hilal.updates).toEqual([]);
  });

  it("pengingat menyebut yang belum update, tugas jatuh tempo, dan yang diputuskan", () => {
    const text = reminderText({ ideas, escalations: [], followUps, members: [HILAL, MOJO], meetingOn: "2026-12-31", today: TODAY, link: "https://x/bdpm/tugasku" });
    expect(text).toContain("• Mojo: X");
    expect(text).toContain("• Mojo: Kirim contoh (X), tenggat besok");
    expect(text).toContain("• Mojo: Kirim contoh, tenggat lewat 1 hari");
    expect(text).toContain("X: usul stop, Biaya besar");
    expect(text).not.toContain("Y:");
    expect(reminderText({ ideas: [], escalations: [], followUps: [], members: [], meetingOn: "2026-12-31", today: TODAY, link: "l" })).toContain("Semua proyek sudah di-update");
    expect(dueText("2026-12-30", TODAY)).toBe("hari ini");
  });
});

describe("isian tugas rapat", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const good = { ideaId: null, meetingOn: "2026-12-24", title: "Kirim", ownerId: ID, dueOn: "2026-12-31" };
  it("wajib orang dan tenggat yang masuk akal", () => {
    expect(parseFollowUp(good)).toMatchObject({ title: "Kirim", ownerId: ID });
    for (const bad of [{ ...good, title: " " }, { ...good, ownerId: "" }, { ...good, dueOn: "2026-12-23" }]) expect(() => parseFollowUp(bad)).toThrow();
    expect(() => parseFollowUpPatch({ status: "ngawur" })).toThrow();
    expect(() => parseStop({ reason: " " })).toThrow();
  });
});
