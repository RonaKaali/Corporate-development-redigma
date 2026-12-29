import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiAuthError } from "@/lib/auth/require-api-session";
import { BdpmDbError } from "@/lib/bdpm/http";
import {
  ATASAN_ID,
  IDEA_ID,
  PM_ID,
  atasanActor,
  bdActor,
  ideaAt,
  jsonRequest,
  reader,
  params,
  pmActor,
  testConfig,
} from "@/lib/bdpm/testing/route-helpers";

const requireBdpmActor = vi.hoisted(() => vi.fn());
const repo = vi.hoisted(() => ({
  listMembers: vi.fn(),
  getConfig: vi.fn(),
  listProposers: vi.fn(),
  listIdeas: vi.fn(),
  listMonthlyCost: vi.fn(),
  latestWeeklyReports: vi.fn(async () => []),
  listOpenEscalations: vi.fn(async () => []),
  getIdeaDetail: vi.fn(),
  createIdea: vi.fn(),
  updateIdea: vi.fn(),
  deleteIdea: vi.fn(),
  getStageContext: vi.fn(),
  listTransitions: vi.fn(),
  applyTransition: vi.fn(),
  getTransition: vi.fn(),
  getEscalation: vi.fn(),
  getRejectionNotice: vi.fn(),
  getHandover: vi.fn(),
}));

vi.mock("@/lib/bdpm/actor", async () => {
  const actual = await vi.importActual<typeof import("@/lib/bdpm/actor")>("@/lib/bdpm/actor");
  return { ...actual, requireBdpmActor };
});
vi.mock("@/lib/bdpm/repository", () => repo);

const db = {};
const as = (actor: unknown) => requireBdpmActor.mockResolvedValue({ actor, db });
const detail = { id: IDEA_ID, title: "Ide" };

beforeEach(() => {
  vi.resetAllMocks();
  repo.getConfig.mockResolvedValue(testConfig);
  repo.getIdeaDetail.mockResolvedValue(detail);
});

describe("bdpm core routes", () => {
  it("GET /me returns the actor and 401 without a session", async () => {
    const { GET } = await import("./me/route");
    as(bdActor);
    const response = await GET(jsonRequest("/api/bdpm/me", "GET"), params({}));
    expect(await response.json()).toEqual({ status: "ok", actor: bdActor });
    requireBdpmActor.mockRejectedValue(new ApiAuthError());
    expect((await GET(jsonRequest("/api/bdpm/me", "GET"), params({}))).status).toBe(401);
  });

  it("GET /members?role= filters candidates (atasan picker) and rejects unknown roles", async () => {
    as(bdActor);
    repo.listMembers.mockResolvedValue([
      { userId: "a", roles: ["atasan"] },
      { userId: "b", roles: ["bd", "pm"] },
      { userId: "c", roles: ["bd", "atasan"] },
    ]);
    const { GET } = await import("./members/route");
    const atasan = await GET(jsonRequest("/api/bdpm/members?role=atasan", "GET"), params({}));
    expect(await atasan.json()).toEqual({
      status: "ok",
      members: [
        { userId: "a", roles: ["atasan"] },
        { userId: "c", roles: ["bd", "atasan"] },
      ],
    });
    const all = await GET(jsonRequest("/api/bdpm/members?role=", "GET"), params({}));
    expect((await all.json()).members).toHaveLength(3);
    const bad = await GET(jsonRequest("/api/bdpm/members?role=boss", "GET"), params({}));
    expect(bad.status).toBe(400);
    expect((await bad.json()).issues).toEqual([{ path: "role", message: "pilihan tidak dikenal" }]);
  });

  it("GET /members and /config pass through", async () => {
    as(reader);
    repo.listMembers.mockResolvedValue([{ userId: "u" }]);
    const members = await (await import("./members/route")).GET(jsonRequest("/api/bdpm/members", "GET"), params({}));
    expect(await members.json()).toEqual({ status: "ok", members: [{ userId: "u" }] });
    const config = await (await import("./config/route")).GET(jsonRequest("/api/bdpm/config", "GET"), params({}));
    expect(await config.json()).toEqual({ status: "ok", config: testConfig });
  });

  it("GET /proposers forwards q", async () => {
    as(bdActor);
    repo.listProposers.mockResolvedValue([]);
    await (await import("./proposers/route")).GET(jsonRequest("/api/bdpm/proposers?q=bud", "GET"), params({}));
    expect(repo.listProposers).toHaveBeenCalledWith(db, "bud");
  });

  it("GET /ideas validates filters", async () => {
    as(bdActor);
    repo.listIdeas.mockResolvedValue([]);
    const { GET } = await import("./ideas/route");
    expect((await GET(jsonRequest("/api/bdpm/ideas?stage=bogus", "GET"), params({}))).status).toBe(400);
    const response = await GET(jsonRequest("/api/bdpm/ideas?stage=saring&status=aktif", "GET"), params({}));
    expect(response.status).toBe(200);
    expect(repo.listIdeas).toHaveBeenCalledWith(db, { stage: "saring", status: "aktif" }, testConfig.rag, expect.any(String));
  });

  it("GET /dashboard counts stage, status and rag", async () => {
    as(bdActor);
    repo.listIdeas.mockResolvedValue([
      { currentStage: "saring", status: "aktif", rag: null },
      { currentStage: "pelaksanaan", status: "aktif", rag: "merah" },
      { currentStage: "selesai", status: "selesai", rag: null },
    ]);
    repo.listMonthlyCost.mockResolvedValue([{ month: "2026-12", plannedRp: 1500, actualRp: 700 }]);
    const body = await (await (await import("./dashboard/route")).GET(jsonRequest("/api/bdpm/dashboard", "GET"), params({}))).json();
    expect(body.monthlyCost).toEqual([{ month: "2026-12", plannedRp: 1500, actualRp: 700 }]);
    expect(repo.listMonthlyCost).toHaveBeenCalledWith(db);
    expect(body.byStage.saring).toBe(1);
    expect(body.byStage.wawancara).toBe(0);
    expect(body.byStatus).toEqual({ aktif: 2, tidak_dilanjutkan: 0, selesai: 1 });
    expect(body.byRag).toEqual({ hijau: 0, kuning: 0, merah: 1 });
    expect(body.ideas).toHaveLength(3);
  });

  it("POST /ideas needs bd, validates, and returns 201 with detail", async () => {
    const { POST } = await import("./ideas/route");
    const body = { title: "Ide", proposer: { name: "Budi", contact: "0812" }, atasanId: ATASAN_ID };
    as(pmActor);
    expect((await POST(jsonRequest("/api/bdpm/ideas", "POST", body), params({}))).status).toBe(403);
    as(bdActor);
    expect((await POST(jsonRequest("/api/bdpm/ideas", "POST", { proposer: {} }), params({}))).status).toBe(400);
    repo.createIdea.mockResolvedValue(IDEA_ID);
    const response = await POST(jsonRequest("/api/bdpm/ideas", "POST", body), params({}));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ status: "ok", idea: detail });
    expect(repo.createIdea).toHaveBeenCalledWith(db, bdActor, { ...body, summary: "" });
  });

  it("GET /ideas/[id] rejects a bad id and returns detail", async () => {
    as(bdActor);
    const { GET } = await import("./ideas/[id]/route");
    expect((await GET(jsonRequest("/api/bdpm/ideas/x", "GET"), params({ id: "x" }))).status).toBe(400);
    const response = await GET(jsonRequest(`/api/bdpm/ideas/${IDEA_ID}`, "GET"), params({ id: IDEA_ID }));
    expect(await response.json()).toEqual({ status: "ok", idea: detail });
  });

  it("PATCH /ideas/[id] is read_only on terminal ideas and updates otherwise", async () => {
    const { PATCH } = await import("./ideas/[id]/route");
    as(atasanActor);
    repo.getStageContext.mockResolvedValue(ideaAt("selesai"));
    const locked = await PATCH(jsonRequest(`/api/bdpm/ideas/${IDEA_ID}`, "PATCH", { pmId: PM_ID }), params({ id: IDEA_ID }));
    expect(locked.status).toBe(403);
    expect(await locked.json()).toEqual({ status: "forbidden", reason: "read_only" });
    repo.getStageContext.mockResolvedValue(ideaAt("dokumen_kejelasan"));
    const done = await PATCH(jsonRequest(`/api/bdpm/ideas/${IDEA_ID}`, "PATCH", { pmId: PM_ID }), params({ id: IDEA_ID }));
    expect(done.status).toBe(200);
    expect(repo.updateIdea).toHaveBeenCalledWith(db, IDEA_ID, { pmId: PM_ID });
  });

  it("PATCH /ideas/[id] lets any atasan edit, even when not the assigned atasan", async () => {
    const { PATCH } = await import("./ideas/[id]/route");
    as({ ...atasanActor, userId: "atasan-lain" });
    repo.getStageContext.mockResolvedValue(ideaAt("pelaksanaan"));
    const res = await PATCH(jsonRequest(`/api/bdpm/ideas/${IDEA_ID}`, "PATCH", { title: "Baru" }), params({ id: IDEA_ID }));
    expect(res.status).toBe(200);
  });

  it("DELETE /ideas/[id] is atasan-only and maps database refusals", async () => {
    const { DELETE } = await import("./ideas/[id]/route");
    const call = () => DELETE(jsonRequest(`/api/bdpm/ideas/${IDEA_ID}`, "DELETE"), params({ id: IDEA_ID }));
    as(bdActor);
    expect((await call()).status).toBe(403);
    expect(repo.deleteIdea).not.toHaveBeenCalled();
    as(atasanActor);
    const ok = await call();
    expect(await ok.json()).toEqual({ status: "ok", deleted: IDEA_ID });
    expect(repo.deleteIdea).toHaveBeenCalledWith(db, IDEA_ID);
    repo.deleteIdea.mockRejectedValue(new BdpmDbError({ code: "P0002", message: "proyek tidak ditemukan" }));
    expect((await call()).status).toBe(404);
  });

  it("GET /ideas/[id]/transitions lists the audit trail", async () => {
    as(reader);
    repo.listTransitions.mockResolvedValue([{ id: "t" }]);
    const response = await (await import("./ideas/[id]/transitions/route")).GET(
      jsonRequest(`/api/bdpm/ideas/${IDEA_ID}/transitions`, "GET"),
      params({ id: IDEA_ID }),
    );
    expect(await response.json()).toEqual({ status: "ok", transitions: [{ id: "t" }] });
  });

  describe("POST /ideas/[id]/transitions", () => {
    const url = `/api/bdpm/ideas/${IDEA_ID}/transitions`;
    const go = { decision: "go", toStage: "saring", expectedFromStage: "wawancara" };

    it("blocks readers before the RPC", async () => {
      as(reader);
      const { POST } = await import("./ideas/[id]/transitions/route");
      expect((await POST(jsonRequest(url, "POST", go), params({ id: IDEA_ID }))).status).toBe(403);
      expect(repo.applyTransition).not.toHaveBeenCalled();
    });

    it("returns idea, transition and optional notice/escalation", async () => {
      as(bdActor);
      repo.applyTransition.mockResolvedValue({ transitionId: "t1", rejectionNoticeId: "r1", escalationId: null });
      repo.getTransition.mockResolvedValue({ id: "t1" });
      repo.getRejectionNotice.mockResolvedValue({ id: "r1" });
      const { POST } = await import("./ideas/[id]/transitions/route");
      const noGo = { decision: "no_go", toStage: "tidak_dilanjutkan", expectedFromStage: "wawancara", reason: "x" };
      const response = await POST(jsonRequest(url, "POST", noGo), params({ id: IDEA_ID }));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok", idea: detail, transition: { id: "t1" }, rejectionNotice: { id: "r1" } });
      expect(repo.getEscalation).not.toHaveBeenCalled();
    });

    it("menolak Selesai sebelum dipakai user dan diserahkan ke Data IT", async () => {
      as(atasanActor);
      const close = { decision: "close", toStage: "selesai", expectedFromStage: "penutupan" };
      const { POST } = await import("./ideas/[id]/transitions/route");
      repo.getHandover.mockResolvedValue({ demoToUserOn: null, usedByUser: true, maintenanceToDataIt: false, notes: "" });
      const blocked = await POST(jsonRequest(url, "POST", close), params({ id: IDEA_ID }));
      expect(blocked.status).toBe(422);
      expect(await blocked.json()).toEqual({ status: "criteria_unmet", missing: ["handover.maintenance_to_data_it"] });
      expect(repo.applyTransition).not.toHaveBeenCalled();
      repo.getHandover.mockResolvedValue({ demoToUserOn: null, usedByUser: true, maintenanceToDataIt: true, notes: "" });
      repo.applyTransition.mockResolvedValue({ transitionId: "t1", rejectionNoticeId: null, escalationId: null });
      expect((await POST(jsonRequest(url, "POST", close), params({ id: IDEA_ID }))).status).toBe(200);
    });

    it("fills allowed actions on illegal_transition and currentStage on conflict", async () => {
      as(bdActor);
      repo.getStageContext.mockResolvedValue(ideaAt("wawancara"));
      const { POST } = await import("./ideas/[id]/transitions/route");
      repo.applyTransition.mockRejectedValue(new BdpmDbError({ code: "BD422", message: "illegal" }));
      const illegal = await POST(jsonRequest(url, "POST", { ...go, toStage: "keputusan" }), params({ id: IDEA_ID }));
      expect(illegal.status).toBe(422);
      const body = await illegal.json();
      expect(body.status).toBe("illegal_transition");
      expect(body.allowed.map((action: { toStage: string }) => action.toStage)).toEqual(["saring", "tidak_dilanjutkan"]);
      repo.applyTransition.mockRejectedValue(new BdpmDbError({ code: "BD409", message: "x", details: "saring" }));
      const stale = await POST(jsonRequest(url, "POST", go), params({ id: IDEA_ID }));
      expect(stale.status).toBe(409);
      expect(await stale.json()).toEqual({ status: "conflict", currentStage: "saring" });
    });
  });
});
