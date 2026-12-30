import { beforeEach, describe, expect, it, vi } from "vitest";
import { CHILD_ID, IDEA_ID, PM_ID, atasanActor, jsonRequest, params, pmActor, reader } from "@/lib/bdpm/testing/route-helpers";

const requireBdpmActor = vi.hoisted(() => vi.fn());
const repo = vi.hoisted(() => ({ listFollowUps: vi.fn(), createFollowUp: vi.fn(), updateFollowUp: vi.fn(), stopIdea: vi.fn() }));
vi.mock("@/lib/bdpm/actor", async () => ({ ...(await vi.importActual<typeof import("@/lib/bdpm/actor")>("@/lib/bdpm/actor")), requireBdpmActor }));
vi.mock("@/lib/bdpm/repository", () => repo);

const { POST } = await import("./follow-ups/route");
const { PATCH } = await import("./follow-ups/[id]/route");
const { POST: STOP } = await import("./ideas/[id]/stop/route");
const as = (actor: unknown) => requireBdpmActor.mockResolvedValue({ actor, db: {} });
const body = { ideaId: IDEA_ID, meetingOn: "2026-12-24", title: "Kirim", ownerId: PM_ID, dueOn: "2026-12-31" };

describe("tugas rapat dan stop", () => {
  beforeEach(() => vi.clearAllMocks());

  it("membuat tugas butuh peran; menandai selesai tidak", async () => {
    as(reader);
    expect((await POST(jsonRequest("/f", "POST", body), params({}))).status).toBe(403);
    expect(repo.createFollowUp).not.toHaveBeenCalled();
    repo.updateFollowUp.mockResolvedValue({ id: CHILD_ID });
    expect((await PATCH(jsonRequest("/f", "PATCH", { status: "selesai" }), params({ id: CHILD_ID }))).status).toBe(200);
    as(pmActor);
    repo.createFollowUp.mockResolvedValue({ id: CHILD_ID });
    expect((await POST(jsonRequest("/f", "POST", body), params({}))).status).toBe(201);
  });

  it("hanya atasan yang bisa menghentikan, dengan alasan", async () => {
    as(pmActor);
    expect((await STOP(jsonRequest("/s", "POST", { reason: "x" }), params({ id: IDEA_ID }))).status).toBe(403);
    as(atasanActor);
    expect((await STOP(jsonRequest("/s", "POST", { reason: " " }), params({ id: IDEA_ID }))).status).toBe(400);
    expect(repo.stopIdea).not.toHaveBeenCalled();
    expect((await STOP(jsonRequest("/s", "POST", { reason: "x" }), params({ id: IDEA_ID }))).status).toBe(200);
  });
});
