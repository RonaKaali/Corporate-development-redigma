import { describe, expect, it } from "vitest";
import { isOk } from "./api";
import { createMockApi } from "./testing/mock-api";
import type { Stage, TransitionInput } from "./types";

const create = async (api = createMockApi()) => {
  const result = await api.createIdea({
    title: "Ide A",
    summary: "Ringkasan",
    proposer: { name: "Budi", contact: "budi@example.com" },
  });
  expect(isOk(result)).toBe(true);
  if (!isOk(result)) throw new Error(result.status);
  return { api, idea: result.idea };
};

const move = async (
  api: ReturnType<typeof createMockApi>,
  id: string,
  input: TransitionInput,
): Promise<Stage> => {
  const result = await api.transition(id, input);
  expect(isOk(result)).toBe(true);
  if (!isOk(result)) throw new Error(result.status);
  return result.idea.currentStage;
};

describe("mock API", () => {
  it("berbagi data antar tab lewat storage yang sama dan menolak tahap basi", async () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const tabA = createMockApi({ storage });
    const tabB = createMockApi({ storage });
    const { idea } = await create(tabA);
    expect(await move(tabB, idea.id, { decision: "go", toStage: "saring", expectedFromStage: "wawancara" })).toBe("saring");
    expect(await tabA.transition(idea.id, { decision: "go", toStage: "saring", expectedFromStage: "wawancara" }))
      .toEqual({ status: "conflict", currentStage: "saring" });
  });

  it("tidak kehilangan tulisan saat baca dan tulis berjalan bersamaan di satu tab", async () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const { api, idea } = await create(createMockApi({ storage }));
    const [written] = await Promise.all([
      api.addInterview(idea.id, { heldOn: "2026-12-02", notes: "Catatan" }),
      api.getIdea(idea.id),
      api.dashboard(),
    ]);
    expect(isOk(written)).toBe(true);
    const fresh = await createMockApi({ storage }).getIdea(idea.id);
    if (!isOk(fresh)) throw new Error(fresh.status);
    expect(fresh.idea.interviews).toHaveLength(1);
  });

  it("menolak ide pada T1 dan mengunci tulisan berikutnya", async () => {
    const { api, idea } = await create();
    const result = await api.transition(idea.id, {
      decision: "no_go",
      toStage: "tidak_dilanjutkan",
      expectedFromStage: "wawancara",
      reason: "Belum jelas",
      resubmitCondition: "Data lengkap",
    });
    expect(isOk(result)).toBe(true);
    if (!isOk(result)) throw new Error(result.status);
    expect(result.idea.status).toBe("tidak_dilanjutkan");
    expect(result.rejectionNotice?.body).toContain("Belum jelas");
    expect(result.rejectionNotice?.body).toContain("Data lengkap");
    expect(await api.updateIdea(idea.id, { title: "Baru" })).toEqual({
      status: "forbidden",
      reason: "read_only",
    });
  });

  it("memeriksa criteria, conflict, aksi ilegal, dan alasan", async () => {
    const { api, idea } = await create();
    expect(await api.transition(idea.id, {
      decision: "go",
      toStage: "saring",
      expectedFromStage: "saring",
    })).toEqual({ status: "conflict", currentStage: "wawancara" });

    expect((await api.transition(idea.id, {
      decision: "close",
      toStage: "selesai",
      expectedFromStage: "wawancara",
    })).status).toBe("illegal_transition");

    expect(await api.transition(idea.id, {
      decision: "no_go",
      toStage: "tidak_dilanjutkan",
      expectedFromStage: "wawancara",
      resubmitCondition: "Lengkap",
    })).toEqual({
      status: "invalid",
      issues: [{ path: "reason", message: "Alasan wajib diisi" }],
    });

    await move(api, idea.id, {
      decision: "go",
      toStage: "saring",
      expectedFromStage: "wawancara",
    });
    await move(api, idea.id, {
      decision: "go",
      toStage: "validasi_scqa",
      expectedFromStage: "saring",
    });
    expect(await api.transition(idea.id, {
      decision: "go",
      toStage: "keputusan",
      expectedFromStage: "validasi_scqa",
    })).toEqual({
      status: "criteria_unmet",
      missing: [
        "scqa.situation",
        "scqa.complication",
        "scqa.question",
        "scqa.answer",
      ],
    });
  });

  it("menempuh jalur penuh, menyimpan transisi append-only, dan menghitung RAG", async () => {
    const { api, idea } = await create();

    await api.addInterview(idea.id, {
      heldOn: "2026-01-01",
      notes: "Wawancara lengkap",
    });
    await move(api, idea.id, { decision: "go", toStage: "saring", expectedFromStage: "wawancara" });
    await move(api, idea.id, { decision: "go", toStage: "validasi_scqa", expectedFromStage: "saring" });

    await api.saveScqa(idea.id, {
      situation: "S",
      complication: "C",
      question: "Q",
      answer: "A",
    });
    await api.saveProgramDoc(idea.id, {
      problem: "Masalah",
      goal: "Tujuan",
      targetMetrics: "100%",
      scopeIn: "Masuk",
      scopeOut: "Keluar",
      costEstimateRp: 100,
      benefitEstimate: "Manfaat",
      bigPlanFlow: "Alur",
      bigPlanMilestones: "Tonggak",
      bigPlanBudgetRp: 100,
    });
    await move(api, idea.id, { decision: "go", toStage: "keputusan", expectedFromStage: "validasi_scqa" });
    await move(api, idea.id, { decision: "go", toStage: "dokumen_kejelasan", expectedFromStage: "keputusan" });
    await api.updateIdea(idea.id, { pmId: "riski" });
    await move(api, idea.id, { decision: "go", toStage: "perencanaan", expectedFromStage: "dokumen_kejelasan" });

    await api.addSprint(idea.id, {
      name: "Sprint 1",
      startsOn: "2026-01-01",
      endsOn: "2026-01-07",
      goal: "Rilis",
    });
    await api.addBacklog(idea.id, {
      title: "Fitur",
      position: 0,
      status: "backlog",
    });
    await api.addTask(idea.id, {
      title: "Tugas terlambat",
      dueOn: "2020-01-01",
      status: "jalan",
    });
    await api.addRisk(idea.id, {
      description: "Risiko",
      impact: "tinggi",
      mitigation: "Mitigasi",
      status: "terbuka",
    });
    await api.addWeeklyReport(idea.id, {
      weekStart: "2026-01-05",
      done: "Selesai",
      next: "Lanjut",
      blockers: "Tidak ada",
      demoable: "Demo",
    });
    await api.addCostEntry(idea.id, {
      kind: "rencana",
      amountRp: 100,
      period: "2026-01-01",
    });
    await api.addCostEntry(idea.id, {
      kind: "realisasi",
      amountRp: 120,
      period: "2026-01-01",
    });

    await move(api, idea.id, { decision: "go", toStage: "pelaksanaan", expectedFromStage: "perencanaan" });
    const escalation = await api.transition(idea.id, {
      decision: "escalate",
      toStage: "pelaksanaan",
      expectedFromStage: "pelaksanaan",
      reason: "Butuh keputusan",
    });
    expect(isOk(escalation)).toBe(true);
    if (!isOk(escalation) || !escalation.escalation) throw new Error("eskalasi gagal");

    const red = await api.monitoring(idea.id);
    expect(isOk(red) && red.rag.effective).toBe("merah");
    const override = await api.setRagOverride(idea.id, {
      color: "kuning",
      reason: "Diterima sementara",
    });
    expect(isOk(override) && override.rag.effective).toBe("kuning");

    await api.decideEscalation(idea.id, escalation.escalation.id, { decision: "Lanjut" });
    await move(api, idea.id, { decision: "go", toStage: "pemantauan", expectedFromStage: "pelaksanaan" });
    await move(api, idea.id, { decision: "close", toStage: "penutupan", expectedFromStage: "pemantauan" });

    await api.saveClosing(idea.id, {
      handoverNotes: "Serah terima",
      finalTestResult: "Lulus",
      targetVsActual: "Sesuai",
      lessons: "Pelajaran",
      mentoringPlan: "Mentoring",
    });
    const signed = await api.signOff(idea.id);
    expect(isOk(signed) && signed.closing.signedOffBy).toBe("riski");
    expect(await move(api, idea.id, {
      decision: "close",
      toStage: "selesai",
      expectedFromStage: "penutupan",
    })).toBe("selesai");

    const transitions = await api.transitions(idea.id);
    expect(isOk(transitions)).toBe(true);
    if (!isOk(transitions)) throw new Error(transitions.status);
    expect(transitions.transitions.length).toBe(10);
    expect(transitions.transitions.map((entry) => entry.id).length)
      .toBe(new Set(transitions.transitions.map((entry) => entry.id)).size);
  });
});
