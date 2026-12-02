import { describe, expect, it } from "vitest";
import { createHttpApi, isOk } from "./api";
import { errorMessage, escalationStageMessage, issueMessage, readErrorMessage } from "./messages";
import { canDecideEscalation, canDecideScope, canEdit } from "./permissions";
import { createMockApi } from "./testing/mock-api";
import type { Actor, Stage } from "./types";

const seedTo = async (stage: "perencanaan" | "pelaksanaan" | "pemantauan" | "penutupan" = "pelaksanaan") => {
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
  if (stage !== "perencanaan") await go("perencanaan", "pelaksanaan");
  if (stage === "pemantauan" || stage === "penutupan") await go("pelaksanaan", "pemantauan");
  if (stage === "penutupan") await go("pemantauan", "penutupan", "close");
  return { api, id };
};


const atasan: Actor = { userId: "a1", email: "a@x.id", displayName: "A", roles: ["atasan"] };
const pm: Actor = { userId: "p1", email: "p@x.id", displayName: "P", roles: ["pm"] };
const idea = (currentStage: Stage, status: "aktif" | "selesai" = "aktif") => ({
  currentStage, status, bdId: "b1", pmId: "p1", atasanId: "a1",
});

describe("eskalasi dari bagian Eskalasi (POST /escalations)", () => {
  it("tombol hanya di pelaksanaan dan pemantauan, hanya untuk PM yang ditunjuk", () => {
    const stages: Stage[] = ["wawancara", "perencanaan", "pelaksanaan", "pemantauan", "penutupan", "selesai"];
    const shown = stages.filter((stage) => canEdit("escalationCreate", idea(stage), pm));
    expect(shown).toEqual(["pelaksanaan", "pemantauan"]);
    expect(canEdit("escalationCreate", idea("pelaksanaan"), { ...pm, userId: "lain" })).toBe(false);
    expect(canEdit("escalationCreate", idea("pelaksanaan"), atasan)).toBe(false);
    expect(canEdit("escalationCreate", idea("pelaksanaan", "selesai"), pm)).toBe(false);
  });

  it.each(["pelaksanaan", "pemantauan"] as const)("201 di %s dan menulis baris riwayat tahap (from = to)", async (stage) => {
    const { api, id } = await seedTo(stage);
    const before = await api.transitions(id);
    const res = await api.createEscalation(id, { question: "Perlu keputusan anggaran" });
    expect(isOk(res) && res.escalation.status).toBe("terbuka");
    const after = await api.transitions(id);
    if (!isOk(before) || !isOk(after)) throw new Error("transisi gagal dibaca");
    expect(after.transitions.length).toBe(before.transitions.length + 1);
    const last = after.transitions.at(-1);
    expect([last?.decision, last?.fromStage, last?.toStage]).toEqual(["escalate", stage, stage]);
  });

  it.each(["perencanaan", "penutupan"] as const)("422 illegal_transition di %s dengan pesan Indonesia yang jelas", async (stage) => {
    const { api, id } = await seedTo(stage);
    const res = await api.createEscalation(id, { question: "Tolong" });
    expect(res.status).toBe("illegal_transition");
    expect(escalationStageMessage(stage)).toBe(
      `Eskalasi hanya bisa diajukan di tahap Pelaksanaan atau Pemantauan. Tahap sekarang: ${stage === "penutupan" ? "Penutupan" : "Perencanaan"}.`,
    );
  });

  it("pertanyaan kosong ditolak di field question", async () => {
    const { api, id } = await seedTo();
    expect(await api.createEscalation(id, { question: "  " })).toEqual({
      status: "invalid", issues: [{ path: "question", message: "wajib diisi" }],
    });
  });

  it("adapter HTTP: POST /escalations, 201, 422 dan 500 diteruskan", async () => {
    const calls: { method: string; url: string }[] = [];
    const reply = (status: number, body: unknown) => (async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url: String(url) });
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;
    const created = await createHttpApi(reply(201, { status: "ok", escalation: { id: "e1" } })).createEscalation("i1", { question: "Q" });
    expect(isOk(created)).toBe(true);
    expect(calls[0]).toEqual({ method: "POST", url: "/api/bdpm/ideas/i1/escalations" });
    expect(await createHttpApi(reply(422, { status: "illegal_transition", allowed: [] })).createEscalation("i1", { question: "Q" }))
      .toEqual({ status: "illegal_transition", allowed: [] });
    expect(await createHttpApi(reply(500, { status: "error" })).createEscalation("i1", { question: "Q" })).toEqual({ status: "error" });
  });
});

describe("keputusan hanya pada baris terbuka oleh atasan yang ditunjuk", () => {
  it("scope: status diajukan, atasan ide, tahap papan, ide aktif", () => {
    expect(canDecideScope(idea("pelaksanaan"), atasan, { status: "diajukan" })).toBe(true);
    expect(canDecideScope(idea("pelaksanaan"), atasan, { status: "disetujui" })).toBe(false);
    expect(canDecideScope(idea("pelaksanaan"), atasan, { status: "ditolak" })).toBe(false);
    expect(canDecideScope(idea("pelaksanaan"), { ...atasan, userId: "lain" }, { status: "diajukan" })).toBe(false);
    expect(canDecideScope(idea("keputusan"), atasan, { status: "diajukan" })).toBe(false);
    expect(canDecideScope(idea("pelaksanaan", "selesai"), atasan, { status: "diajukan" })).toBe(false);
    expect(canDecideScope(idea("pelaksanaan"), pm, { status: "diajukan" })).toBe(false);
  });

  it("eskalasi: status terbuka, atasan ide DAN penerima eskalasi", () => {
    const open = { status: "terbuka", assigneeId: "a1" };
    expect(canDecideEscalation(idea("pemantauan"), atasan, open)).toBe(true);
    expect(canDecideEscalation(idea("pemantauan"), atasan, { ...open, status: "diputus" })).toBe(false);
    expect(canDecideEscalation(idea("pemantauan"), atasan, { ...open, assigneeId: "a2" })).toBe(false);
    expect(canDecideEscalation(idea("perencanaan"), atasan, open)).toBe(true);
    expect(canDecideEscalation(idea("wawancara"), atasan, open)).toBe(false);
  });
});

describe("pesan kesalahan", () => {
  it("400 pmId/atasanId memberi pesan peran di field yang benar", () => {
    expect(issueMessage({ path: "pmId", message: "tidak valid" })).toBe("Pilih anggota yang punya peran PM.");
    expect(issueMessage({ path: "atasanId", message: "tidak valid" })).toBe("Pilih anggota yang punya peran atasan.");
    expect(issueMessage({ path: "title", message: "Judul wajib diisi" })).toBe("Judul wajib diisi");
    expect(errorMessage({ status: "invalid", issues: [{ path: "pmId", message: "tidak valid" }] }))
      .toBe("Data belum valid: Pilih anggota yang punya peran PM.");
  });

  it("mock: pmId bukan PM ditolak di path pmId, atasanId bukan atasan di path atasanId", async () => {
    const { api, id } = await seedTo("perencanaan");
    const members = await api.members();
    if (!isOk(members)) throw new Error("members");
    const nonPm = members.members.find((m) => !m.roles.includes("pm"));
    if (nonPm) {
      expect(await api.updateIdea(id, { pmId: nonPm.userId })).toEqual({ status: "invalid", issues: [{ path: "pmId", message: "tidak valid" }] });
    }
    expect(await api.updateIdea(id, { atasanId: "tidak-ada" })).toEqual({ status: "invalid", issues: [{ path: "atasanId", message: "tidak valid" }] });
  });

  it("403 tanpa alasan saat membaca = akun belum anggota; dengan alasan tetap pesan alasan", () => {
    expect(readErrorMessage({ status: "forbidden" })).toBe(
      "Akunmu belum terdaftar sebagai anggota tim BD/PM. Minta admin menambahkan akunmu, lalu muat ulang halaman ini.",
    );
    expect(readErrorMessage({ status: "forbidden", reason: "read_only" })).toBe("Ide ini sudah final, tidak bisa diubah.");
    expect(readErrorMessage({ status: "not_found" })).toBe(errorMessage({ status: "not_found" }));
    expect(errorMessage({ status: "forbidden" })).toBe("Kamu tidak punya akses untuk aksi ini.");
  });

  it("500 error dan 503 unavailable punya pesan berbeda; adapter memetakan keduanya", async () => {
    expect(errorMessage({ status: "error" })).not.toBe(errorMessage({ status: "unavailable" }));
    const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    expect(await createHttpApi(reply(500, { status: "error" })).me()).toEqual({ status: "error" });
    expect(await createHttpApi(reply(503, { status: "unavailable" })).me()).toEqual({ status: "unavailable" });
    expect(await createHttpApi(reply(500, "<html>")).me()).toEqual({ status: "error" });
    expect(await createHttpApi((async () => { throw new Error("offline"); }) as unknown as typeof fetch).me()).toEqual({ status: "unavailable" });
    expect(await createHttpApi(reply(403, { status: "forbidden" })).members()).toEqual({ status: "forbidden" });
  });
});
