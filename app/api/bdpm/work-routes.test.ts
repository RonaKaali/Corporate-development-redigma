import { beforeEach, describe, expect, it, vi } from "vitest";
import { BdpmDbError } from "@/lib/bdpm/http";
import {
  CHILD_ID,
  IDEA_ID,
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
  getConfig: vi.fn(),
  getStageContext: vi.fn(),
  createInterview: vi.fn(),
  updateInterview: vi.fn(),
  upsertScqa: vi.fn(),
  upsertProgramDoc: vi.fn(),
  createChild: vi.fn(),
  updateChild: vi.fn(),
  deleteChild: vi.fn(),
  assertChildOfIdea: vi.fn(),
  getBoard: vi.fn(),
  getMonitoring: vi.fn(),
  upsertRagOverride: vi.fn(),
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

beforeEach(() => {
  vi.resetAllMocks();
  repo.getConfig.mockResolvedValue(testConfig);
});

describe("bdpm work routes", () => {
  it("interviews: bd inside wawancara/saring only", async () => {
    const { POST } = await import("./ideas/[id]/interviews/route");
    const body = { heldOn: "2026-12-01", notes: "catatan" };
    as(bdActor);
    at("validasi_scqa");
    const locked = await POST(jsonRequest(`${base}/interviews`, "POST", body), idOnly);
    expect(await locked.json()).toEqual({ status: "forbidden", reason: "stage_locked" });
    at("saring");
    repo.createInterview.mockResolvedValue({ id: "iv" });
    const done = await POST(jsonRequest(`${base}/interviews`, "POST", body), idOnly);
    expect(done.status).toBe(201);
    expect(await done.json()).toEqual({ status: "ok", interview: { id: "iv" } });
    expect(repo.createInterview).toHaveBeenCalledWith(db, IDEA_ID, bdActor, body);
  });

  it("interviews PATCH scopes to the idea", async () => {
    const { PATCH } = await import("./ideas/[id]/interviews/[interviewId]/route");
    as(bdActor);
    at("wawancara");
    repo.updateInterview.mockResolvedValue({ id: CHILD_ID });
    const response = await PATCH(
      jsonRequest(`${base}/interviews/${CHILD_ID}`, "PATCH", { notes: "baru" }),
      params({ id: IDEA_ID, interviewId: CHILD_ID }),
    );
    expect(response.status).toBe(200);
    expect(repo.updateInterview).toHaveBeenCalledWith(db, IDEA_ID, CHILD_ID, { notes: "baru" });
  });

  it("scqa PUT by bd at keputusan, program-doc PUT by pm at dokumen_kejelasan", async () => {
    as(bdActor);
    at("keputusan");
    repo.upsertScqa.mockResolvedValue({ situation: "s" });
    const scqa = await (await import("./ideas/[id]/scqa/route")).PUT(jsonRequest(`${base}/scqa`, "PUT", { situation: "s" }), idOnly);
    expect(await scqa.json()).toEqual({ status: "ok", scqa: { situation: "s" } });
    as(pmActor);
    at("dokumen_kejelasan");
    repo.upsertProgramDoc.mockResolvedValue({ goal: "g" });
    const doc = await (await import("./ideas/[id]/program-doc/route")).PUT(jsonRequest(`${base}/program-doc`, "PUT", { goal: "g" }), idOnly);
    expect(await doc.json()).toEqual({ status: "ok", programDoc: { goal: "g" } });
    at("perencanaan");
    const late = await (await import("./ideas/[id]/program-doc/route")).PUT(jsonRequest(`${base}/program-doc`, "PUT", { goal: "g" }), idOnly);
    expect(late.status).toBe(403);
  });

  it("sprints POST: role-less reader 403, pm outside window stage_locked, pm inside 201", async () => {
    const { POST } = await import("./ideas/[id]/sprints/route");
    const body = { name: "S1", startsOn: "2026-12-01", endsOn: "2026-12-14" };
    as(reader);
    at("pelaksanaan");
    expect((await POST(jsonRequest(`${base}/sprints`, "POST", body), idOnly)).status).toBe(403);
    as(pmActor);
    at("dokumen_kejelasan");
    expect(await (await POST(jsonRequest(`${base}/sprints`, "POST", body), idOnly)).json()).toEqual({
      status: "forbidden",
      reason: "stage_locked",
    });
    at("perencanaan");
    repo.createChild.mockResolvedValue({ id: "s1" });
    const response = await POST(jsonRequest(`${base}/sprints`, "POST", body), idOnly);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ status: "ok", sprint: { id: "s1" } });
    expect(repo.createChild).toHaveBeenCalledWith(db, "sprints", IDEA_ID, { ...body, goal: "" });
  });

  it("tasks POST checks backlogItemId belongs to the idea", async () => {
    const { POST } = await import("./ideas/[id]/tasks/route");
    as(pmActor);
    at("pelaksanaan");
    repo.createChild.mockResolvedValue({ id: "t1" });
    await POST(jsonRequest(`${base}/tasks`, "POST", { title: "T", backlogItemId: CHILD_ID }), idOnly);
    expect(repo.assertChildOfIdea).toHaveBeenCalledWith(db, "backlog", IDEA_ID, CHILD_ID, "backlogItemId");
  });

  it("backlog PATCH and risks DELETE", async () => {
    as(pmActor);
    at("pemantauan");
    repo.updateChild.mockResolvedValue({ id: CHILD_ID, status: "selesai" });
    const patched = await (await import("./ideas/[id]/backlog/[itemId]/route")).PATCH(
      jsonRequest(`${base}/backlog/${CHILD_ID}`, "PATCH", { status: "selesai" }),
      params({ id: IDEA_ID, itemId: CHILD_ID }),
    );
    expect(await patched.json()).toEqual({ status: "ok", backlogItem: { id: CHILD_ID, status: "selesai" } });
    const removed = await (await import("./ideas/[id]/risks/[riskId]/route")).DELETE(
      jsonRequest(`${base}/risks/${CHILD_ID}`, "DELETE"),
      params({ id: IDEA_ID, riskId: CHILD_ID }),
    );
    expect(await removed.json()).toEqual({ status: "ok" });
    expect(repo.deleteChild).toHaveBeenCalledWith(db, "risks", IDEA_ID, CHILD_ID);
  });

  it("weekly report rejects a non-Monday weekStart with 400 before any write", async () => {
    const { POST } = await import("./ideas/[id]/weekly-reports/route");
    as(pmActor);
    at("pelaksanaan");
    const response = await POST(jsonRequest(`${base}/weekly-reports`, "POST", { weekStart: "2026-12-01", done: "a", next: "b" }), idOnly);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "invalid", issues: [{ path: "weekStart", message: "harus hari Senin" }] });
    expect(repo.createChild).not.toHaveBeenCalled();
  });

  it("weekly report duplicate week is 409 and author is the actor", async () => {
    const { POST } = await import("./ideas/[id]/weekly-reports/route");
    as(pmActor);
    at("pelaksanaan");
    repo.createChild.mockRejectedValue(new BdpmDbError({ code: "23505", message: "dup" }));
    const response = await POST(jsonRequest(`${base}/weekly-reports`, "POST", { weekStart: "2026-11-30", done: "a", next: "b", demoable: "c" }), idOnly);
    expect(response.status).toBe(409);
    expect(repo.createChild).toHaveBeenCalledWith(db, "weeklyReports", IDEA_ID, expect.objectContaining({ authorId: pmActor.userId }));
  });

  it("cost entries POST and DELETE", async () => {
    as(pmActor);
    at("pelaksanaan");
    repo.createChild.mockResolvedValue({ id: "c1" });
    const made = await (await import("./ideas/[id]/cost-entries/route")).POST(
      jsonRequest(`${base}/cost-entries`, "POST", { kind: "realisasi", amountRp: 1500000, period: "2026-12-01" }),
      idOnly,
    );
    expect(await made.json()).toEqual({ status: "ok", costEntry: { id: "c1" } });
    const removed = await (await import("./ideas/[id]/cost-entries/[entryId]/route")).DELETE(
      jsonRequest(`${base}/cost-entries/${CHILD_ID}`, "DELETE"),
      params({ id: IDEA_ID, entryId: CHILD_ID }),
    );
    expect(removed.status).toBe(200);
  });

  it("board and monitoring GET for readers", async () => {
    as(reader);
    repo.getBoard.mockResolvedValue({ sprints: [], backlog: [], tasks: [], risks: [] });
    const board = await (await import("./ideas/[id]/board/route")).GET(jsonRequest(`${base}/board`, "GET"), idOnly);
    expect(await board.json()).toEqual({ status: "ok", sprints: [], backlog: [], tasks: [], risks: [] });
    repo.getMonitoring.mockResolvedValue({ plannedRp: 1 });
    const monitoring = await (await import("./ideas/[id]/monitoring/route")).GET(jsonRequest(`${base}/monitoring`, "GET"), idOnly);
    expect(await monitoring.json()).toEqual({ status: "ok", plannedRp: 1 });
    expect(repo.getMonitoring).toHaveBeenCalledWith(db, IDEA_ID, testConfig.rag, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
  });

  it("rag-override PUT by pm returns the rag view", async () => {
    as(pmActor);
    at("pemantauan");
    repo.upsertRagOverride.mockResolvedValue({ effective: "kuning" });
    const response = await (await import("./ideas/[id]/rag-override/route")).PUT(
      jsonRequest(`${base}/rag-override`, "PUT", { color: "kuning", reason: "vendor telat" }),
      idOnly,
    );
    expect(await response.json()).toEqual({ status: "ok", rag: { effective: "kuning" } });
  });
});
