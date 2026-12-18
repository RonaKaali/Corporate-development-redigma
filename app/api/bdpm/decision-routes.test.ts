import { beforeEach, describe, expect, it, vi } from "vitest";
import { BdpmDbError } from "@/lib/bdpm/http";
import {
  CHILD_ID,
  IDEA_ID,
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
  getStageContext: vi.fn(),
  getConfig: vi.fn(),
  applyTransition: vi.fn(),
  getEscalation: vi.fn(),
  createScopeChange: vi.fn(),
  listScopeChanges: vi.fn(),
  decideScopeChange: vi.fn(),
  listEscalations: vi.fn(),
  decideEscalation: vi.fn(),
  getClosing: vi.fn(),
  upsertClosing: vi.fn(),
  signOffClosing: vi.fn(),
  getRejectionNotice: vi.fn(),
}));

vi.mock("@/lib/bdpm/actor", async () => {
  const actual = await vi.importActual<typeof import("@/lib/bdpm/actor")>("@/lib/bdpm/actor");
  return { ...actual, requireBdpmActor };
});
vi.mock("@/lib/bdpm/repository", () => repo);

const db = {};
const as = (actor: unknown) => requireBdpmActor.mockResolvedValue({ actor, db });
const at = (stage: Parameters<typeof ideaAt>[0]) => repo.getStageContext.mockResolvedValue(ideaAt(stage));
const base = `/api/bdpm/ideas/${IDEA_ID}`;
const idOnly = params({ id: IDEA_ID });

beforeEach(() => vi.resetAllMocks());

describe("bdpm decision routes", () => {
  it("scope change: pm proposes, atasan decides, pm cannot decide", async () => {
    at("pelaksanaan");
    as(pmActor);
    repo.createScopeChange.mockResolvedValue({ id: "sc" });
    const body = { proposal: "tambah fitur", reason: "klien minta", costImpactRp: 2000000 };
    const proposed = await (await import("./ideas/[id]/scope-changes/route")).POST(jsonRequest(`${base}/scope-changes`, "POST", body), idOnly);
    expect(proposed.status).toBe(201);
    expect(repo.createScopeChange).toHaveBeenCalledWith(db, IDEA_ID, pmActor, { ...body, scheduleImpactDays: 0 });
    const { POST } = await import("./ideas/[id]/scope-changes/[changeId]/decision/route");
    const ctx = params({ id: IDEA_ID, changeId: CHILD_ID });
    expect((await POST(jsonRequest(`${base}/scope-changes/${CHILD_ID}/decision`, "POST", { approve: true }), ctx)).status).toBe(403);
    as(atasanActor);
    repo.decideScopeChange.mockResolvedValue({ id: CHILD_ID, status: "disetujui" });
    const decided = await POST(jsonRequest(`${base}/scope-changes/${CHILD_ID}/decision`, "POST", { approve: true }), ctx);
    expect(await decided.json()).toEqual({ status: "ok", scopeChange: { id: CHILD_ID, status: "disetujui" } });
  });

  it("GET scope-changes lists newest first for readers", async () => {
    as(reader);
    at("pelaksanaan");
    repo.listScopeChanges.mockResolvedValue([{ id: "s2" }, { id: "s1" }]);
    const response = await (await import("./ideas/[id]/scope-changes/route")).GET(jsonRequest(`${base}/scope-changes`, "GET"), idOnly);
    expect(await response.json()).toEqual({ status: "ok", scopeChanges: [{ id: "s2" }, { id: "s1" }] });
    expect(repo.listScopeChanges).toHaveBeenCalledWith(db, IDEA_ID);
  });

  it("escalations: readers list, pm raises with the idea context, atasan decides", async () => {
    const collection = await import("./ideas/[id]/escalations/route");
    as(reader);
    at("pemantauan");
    repo.listEscalations.mockResolvedValue([]);
    expect(await (await collection.GET(jsonRequest(`${base}/escalations`, "GET"), idOnly)).json()).toEqual({ status: "ok", escalations: [] });
    as(pmActor);
    repo.applyTransition.mockResolvedValue({ transitionId: "t1", rejectionNoticeId: null, escalationId: "e1" });
    repo.getEscalation.mockResolvedValue({ id: "e1" });
    const raised = await collection.POST(jsonRequest(`${base}/escalations`, "POST", { question: "tambah budget?" }), idOnly);
    expect(raised.status).toBe(201);
    expect(repo.applyTransition).toHaveBeenCalledWith(db, IDEA_ID, {
      decision: "escalate",
      toStage: "pemantauan",
      expectedFromStage: "pemantauan",
      reason: "tambah budget?",
    });
    expect(repo.getEscalation).toHaveBeenCalledWith(db, "e1");
    expect(await raised.json()).toEqual({ status: "ok", escalation: { id: "e1" } });
    as(atasanActor);
    repo.decideEscalation.mockResolvedValue({ id: CHILD_ID, status: "diputus" });
    const decided = await (await import("./ideas/[id]/escalations/[escId]/decision/route")).POST(
      jsonRequest(`${base}/escalations/${CHILD_ID}/decision`, "POST", { decision: "setuju" }),
      params({ id: IDEA_ID, escId: CHILD_ID }),
    );
    expect(await decided.json()).toEqual({ status: "ok", escalation: { id: CHILD_ID, status: "diputus" } });
  });

  it("escalations POST: 422 illegal_transition where escalate is not an edge, 403 for readers", async () => {
    const collection = await import("./ideas/[id]/escalations/route");
    as(pmActor);
    at("perencanaan");
    repo.getConfig.mockResolvedValue(testConfig);
    repo.applyTransition.mockRejectedValue(new BdpmDbError({ code: "BD422", message: "x" }));
    const response = await collection.POST(jsonRequest(`${base}/escalations`, "POST", { question: "tambah budget?" }), idOnly);
    expect(response.status).toBe(422);
    const body = (await response.json()) as { status: string; allowed: unknown };
    expect(body.status).toBe("illegal_transition");
    expect(Array.isArray(body.allowed)).toBe(true);
    expect(repo.getEscalation).not.toHaveBeenCalled();
    as(reader);
    at("pelaksanaan");
    expect((await collection.POST(jsonRequest(`${base}/escalations`, "POST", { question: "q" }), idOnly)).status).toBe(403);
    expect(repo.applyTransition).toHaveBeenCalledTimes(1);
  });

  it("closing: GET for readers, PUT by pm only in penutupan, sign-off by atasan", async () => {
    const closing = await import("./ideas/[id]/closing/route");
    as(bdActor);
    repo.getClosing.mockResolvedValue({ lessons: null });
    expect(await (await closing.GET(jsonRequest(`${base}/closing`, "GET"), idOnly)).json()).toEqual({ status: "ok", closing: { lessons: null } });
    as(pmActor);
    at("pemantauan");
    expect(await (await closing.PUT(jsonRequest(`${base}/closing`, "PUT", { lessons: "x" }), idOnly)).json()).toEqual({
      status: "forbidden",
      reason: "stage_locked",
    });
    at("penutupan");
    repo.upsertClosing.mockResolvedValue({ lessons: "x" });
    expect((await closing.PUT(jsonRequest(`${base}/closing`, "PUT", { lessons: "x" }), idOnly)).status).toBe(200);
    const signOff = (await import("./ideas/[id]/closing/sign-off/route")).POST;
    expect((await signOff(jsonRequest(`${base}/closing/sign-off`, "POST"), idOnly)).status).toBe(403);
    as(atasanActor);
    repo.signOffClosing.mockResolvedValue({ signedOffBy: atasanActor.userId });
    const signed = await signOff(jsonRequest(`${base}/closing/sign-off`, "POST"), idOnly);
    expect(await signed.json()).toEqual({ status: "ok", closing: { signedOffBy: atasanActor.userId } });
  });

  it("rejection notice GET returns null when none", async () => {
    as(bdActor);
    at("wawancara");
    repo.getRejectionNotice.mockResolvedValue(null);
    const response = await (await import("./ideas/[id]/rejection-notice/route")).GET(jsonRequest(`${base}/rejection-notice`, "GET"), idOnly);
    expect(await response.json()).toEqual({ status: "ok", rejectionNotice: null });
  });
});
