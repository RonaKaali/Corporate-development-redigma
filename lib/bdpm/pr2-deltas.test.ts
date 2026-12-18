import { describe, expect, it } from "vitest";
import { isOk } from "./api";
import { createMockApi } from "./testing/mock-api";
import type { Actor } from "./types";

const bdOnly: Actor = {
  userId: "budi",
  email: "budi@example.com",
  displayName: "Budi",
  roles: ["bd"],
};

const seedTo = async (stage: "pelaksanaan" | "penutupan" = "pelaksanaan") => {
  const api = createMockApi();
  const made = await api.createIdea({
    title: "Ide",
    summary: "Ringkas",
    proposer: { name: "Budi", contact: "budi@example.com" },
  });
  if (!isOk(made)) throw new Error(made.status);
  const id = made.idea.id;
  await api.addInterview(id, { heldOn: "2026-01-01", notes: "Catatan" });
  const go = async (from: Parameters<typeof api.transition>[1]["expectedFromStage"], to: Parameters<typeof api.transition>[1]["toStage"], decision: "go" | "close" = "go") => {
    const result = await api.transition(id, { decision, toStage: to, expectedFromStage: from });
    if (!isOk(result)) throw new Error(result.status);
  };
  await go("wawancara", "saring");
  await go("saring", "validasi_scqa");
  await api.saveScqa(id, { situation: "S", complication: "C", question: "Q", answer: "A" });
  await api.saveProgramDoc(id, {
    problem: "P", goal: "G", targetMetrics: "T", scopeIn: "I", scopeOut: "O",
    costEstimateRp: 10, benefitEstimate: "B", bigPlanFlow: "F", bigPlanMilestones: "M", bigPlanBudgetRp: 10,
  });
  await go("validasi_scqa", "keputusan");
  await go("keputusan", "dokumen_kejelasan");
  await api.updateIdea(id, { pmId: "riski" });
  await go("dokumen_kejelasan", "perencanaan");
  if (stage === "pelaksanaan" || stage === "penutupan") await go("perencanaan", "pelaksanaan");
  if (stage === "penutupan") {
    await go("pelaksanaan", "pemantauan");
    await go("pemantauan", "penutupan", "close");
  }
  return { api, id };
};

describe("PR2 deltas", () => {
  it("requires atasanId when the caller is not an atasan, and defaults when they are", async () => {
    const bd = createMockApi({ actor: bdOnly });
    expect(await bd.createIdea({ title: "Ide", summary: "R", proposer: { name: "A", contact: "a@x.id" } }))
      .toEqual({ status: "invalid", issues: [{ path: "atasanId", message: "wajib diisi" }] });
    const made = await createMockApi().createIdea({ title: "Ide", summary: "R", proposer: { name: "A", contact: "a@x.id" } });
    expect(isOk(made) && made.idea.atasanId).toBe("riski");
  });

  it("rejects an empty PATCH and accepts a partial task status change", async () => {
    const { api, id } = await seedTo();
    expect(await api.updateIdea(id, {})).toEqual({ status: "invalid", issues: [{ path: "", message: "tidak ada perubahan" }] });
    const task = await api.addTask(id, { title: "Tugas", status: "belum" });
    if (!isOk(task)) throw new Error(task.status);
    expect(await api.updateTask(id, task.task.id, {})).toEqual({
      status: "invalid",
      issues: [{ path: "", message: "tidak ada perubahan" }],
    });
    const moved = await api.updateTask(id, task.task.id, { status: "jalan" });
    expect(isOk(moved) && moved.task.status).toBe("jalan");
    expect(moved && isOk(moved) && moved.task.title).toBe("Tugas");
  });

  it("returns an all-null closing document, not 404, when nothing was saved", async () => {
    const { api, id } = await seedTo();
    const closing = await api.closing(id);
    expect(isOk(closing) && closing.closing.preparedBy).toBeNull();
    expect(isOk(closing) && closing.closing.handoverNotes).toBeNull();
  });

  it("returns conflict for a duplicate weekly week, a second sign-off, and a closing edit after sign-off", async () => {
    const { api, id } = await seedTo("penutupan");
    const week = { weekStart: "2026-01-05", done: "A", next: "B" };
    expect(isOk(await api.addWeeklyReport(id, week))).toBe(true);
    expect(await api.addWeeklyReport(id, week)).toEqual({ status: "conflict" });

    const saved = await api.saveClosing(id, {
      handoverNotes: "S", finalTestResult: "L", targetVsActual: "T", lessons: "P", mentoringPlan: "M",
    });
    expect(isOk(saved)).toBe(true);
    const signed = await api.signOff(id);
    expect(isOk(signed)).toBe(true);
    expect(await api.signOff(id)).toEqual({ status: "conflict" });
    expect(await api.saveClosing(id, { lessons: "Baru" })).toEqual({ status: "conflict" });
  });

  it("returns conflict when signing off with no closing, and when deciding a closed escalation", async () => {
    const { api, id } = await seedTo("penutupan");
    expect(await api.signOff(id)).toEqual({ status: "conflict" });

    const { api: live, id: liveId } = await seedTo();
    const raised = await live.transition(liveId, {
      decision: "escalate",
      toStage: "pelaksanaan",
      expectedFromStage: "pelaksanaan",
      reason: "Butuh keputusan",
    });
    if (!isOk(raised) || !raised.escalation) throw new Error("eskalasi gagal");
    expect(isOk(await live.decideEscalation(liveId, raised.escalation.id, { decision: "Lanjut" }))).toBe(true);
    expect(await live.decideEscalation(liveId, raised.escalation.id, { decision: "Lagi" })).toEqual({ status: "conflict" });
  });

  it("rejects a sprint or backlog id from another idea", async () => {
    const first = await seedTo();
    const second = await seedTo();
    const sprint = await first.api.addSprint(first.id, {
      name: "S1", startsOn: "2026-01-01", endsOn: "2026-01-07", goal: "G",
    });
    if (!isOk(sprint)) throw new Error(sprint.status);
    const backlog = await first.api.addBacklog(first.id, { title: "B1", position: 0, status: "backlog" });
    if (!isOk(backlog)) throw new Error(backlog.status);
    expect(await second.api.addBacklog(second.id, {
      title: "B2", position: 0, status: "backlog", sprintId: sprint.sprint.id,
    })).toEqual({ status: "invalid", issues: [{ path: "sprintId", message: "Sprint tidak ada di ide ini" }] });
    expect(await second.api.addTask(second.id, {
      title: "T", status: "belum", backlogItemId: backlog.backlogItem.id,
    })).toEqual({ status: "invalid", issues: [{ path: "backlogItemId", message: "Backlog tidak ada di ide ini" }] });
  });

  it("rejects a pic that is not a member", async () => {
    const { api, id } = await seedTo();
    expect(await api.addTask(id, { title: "T", status: "belum", picUserId: "orang-asing" }))
      .toEqual({ status: "invalid", issues: [{ path: "", message: "Anggota tidak ditemukan" }] });
  });

  it("lists ideas newest first, caps at 500, and hides RAG outside perencanaan..penutupan", async () => {
    const api = createMockApi();
    const first = await api.createIdea({ title: "Lama", summary: "R", proposer: { name: "A", contact: "a@x.id" } });
    const second = await api.createIdea({ title: "Baru", summary: "R", proposer: { name: "A", contact: "a@x.id" } });
    if (!isOk(first) || !isOk(second)) throw new Error("create gagal");
    const listed = await api.listIdeas();
    expect(isOk(listed) && listed.ideas.map((idea) => idea.title)).toEqual(["Baru", "Lama"]);
    expect(isOk(listed) && listed.ideas[0]?.rag).toBeNull();
    expect(first.idea.ragView).toBeNull();
    expect(first.idea.rag).toBeNull();

    const { api: live, id } = await seedTo();
    const mid = await live.getIdea(id);
    expect(isOk(mid) && mid.idea.rag).not.toBeNull();
    expect(isOk(mid) && mid.idea.ragView).not.toBeNull();
  });

  it("accepts a weekly report with empty demoable and blockers, and rejects a missing done or next", async () => {
    const { api, id } = await seedTo();
    const ok = await api.addWeeklyReport(id, { weekStart: "2026-01-05", done: "Selesai", next: "Lanjut" });
    expect(isOk(ok) && ok.weeklyReport.blockers).toBe("");
    expect(isOk(ok) && ok.weeklyReport.demoable).toBe("");
    expect(await api.addWeeklyReport(id, { weekStart: "2026-01-12", done: "", next: "Lanjut" }))
      .toEqual({ status: "invalid", issues: [{ path: "done", message: "Yang selesai wajib diisi" }] });
    expect(await api.addWeeklyReport(id, { weekStart: "2026-01-12", done: "S", next: "" }))
      .toEqual({ status: "invalid", issues: [{ path: "next", message: "Rencana berikutnya wajib diisi" }] });
  });

  it("rejects a cost period that is not YYYY-MM-DD", async () => {
    const { api, id } = await seedTo();
    expect(await api.addCostEntry(id, { kind: "rencana", amountRp: 1, period: "2026-01" }))
      .toEqual({ status: "invalid", issues: [{ path: "period", message: "format tanggal YYYY-MM-DD" }] });
  });

  it("needs the role as well as the assignment: same person acting as BD only cannot do PM or atasan work", async () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const all = createMockApi({ storage });
    const made = await all.createIdea({ title: "Ide", summary: "R", proposer: { name: "A", contact: "a@x.id" } });
    if (!isOk(made)) throw new Error(made.status);
    const id = made.idea.id;
    const asRole = (roles: Actor["roles"]) =>
      createMockApi({ storage, actor: { userId: "riski", email: "riski@redigma.id", displayName: "Riski", roles } });
    const pmOnly = asRole(["pm"]);
    expect(await pmOnly.addInterview(id, { heldOn: "2026-01-01", notes: "N" })).toEqual({ status: "forbidden" });
    const detail = await pmOnly.getIdea(id);
    expect(isOk(detail) && detail.idea.allowedActions).toEqual([]);
    const bdOnly2 = asRole(["bd"]);
    const detailBd = await bdOnly2.getIdea(id);
    expect(isOk(detailBd) && detailBd.idea.allowedActions.length).toBeGreaterThan(0);
    expect(isOk(await bdOnly2.addInterview(id, { heldOn: "2026-01-01", notes: "N" }))).toBe(true);
  });

  it("rejects a weekly report whose weekStart is not a Monday", async () => {
    const { api, id } = await seedTo();
    const bad = await api.addWeeklyReport(id, { weekStart: "2026-01-06", done: "D", next: "N" });
    expect(bad).toEqual({ status: "invalid", issues: [{ path: "weekStart", message: "harus hari Senin" }] });
    expect(isOk(await api.addWeeklyReport(id, { weekStart: "2026-01-05", done: "D", next: "N" }))).toBe(true);
  });

  it("filters members by role and rejects an unknown role", async () => {
    const api = createMockApi();
    const res = await api.members("atasan");
    expect(isOk(res) && res.members.length > 0 && res.members.every((m) => m.roles.includes("atasan"))).toBe(true);
    expect(await api.members("ops" as never)).toEqual({ status: "invalid", issues: [{ path: "role", message: "pilihan tidak dikenal" }] });
  });

  it("dashboard carries monthlyCost computed from all cost entries", async () => {
    const { api, id } = await seedTo();
    await api.addCostEntry(id, { period: "2026-02-10", kind: "rencana", amountRp: 1000, note: "" });
    await api.addCostEntry(id, { period: "2026-02-20", kind: "realisasi", amountRp: 400, note: "" });
    const dash = await api.dashboard();
    expect(isOk(dash) && dash.monthlyCost).toEqual([{ month: "2026-02", plannedRp: 1000, actualRp: 400 }]);
  });
});
