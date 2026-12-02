import { beforeEach, describe, expect, it, vi } from "vitest";
import { BdpmHttpError } from "./http";

const requireApiSession = vi.hoisted(() => vi.fn());
const loadMember = vi.hoisted(() => vi.fn());
const bdpmDb = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/require-api-session", () => ({
  ApiAuthError: class ApiAuthError extends Error {},
  requireApiSession,
}));
vi.mock("./db", () => ({ bdpmDb }));
vi.mock("./repository", () => ({ loadMember }));

const status = (error: unknown) => (error instanceof BdpmHttpError ? error.httpStatus : -1);

describe("requireBdpmActor", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireApiSession.mockResolvedValue({ userId: "u1" });
    bdpmDb.mockResolvedValue({});
  });

  it("builds an actor from bdpm membership only", async () => {
    const { requireBdpmActor } = await import("./actor");
    loadMember.mockResolvedValue({ email: "r@x", displayName: "Riski", roles: ["bd", "pm"] });
    const { actor } = await requireBdpmActor();
    expect(actor).toEqual({ userId: "u1", email: "r@x", displayName: "Riski", roles: ["bd", "pm"] });
  });

  it("rejects a signed-in user who is not a bdpm member (no ops fallback)", async () => {
    const { requireBdpmActor } = await import("./actor");
    loadMember.mockResolvedValue(null);
    expect(status(await requireBdpmActor().catch((error: unknown) => error))).toBe(403);
  });

  it("lets a member with no roles in as a reader", async () => {
    const { requireBdpmActor } = await import("./actor");
    loadMember.mockResolvedValue({ email: "z@x", displayName: "Zahid", roles: [] });
    const { actor } = await requireBdpmActor();
    expect(actor.roles).toEqual([]);
  });

  it("requireWriter rejects readers", async () => {
    const { requireWriter } = await import("./actor");
    expect(() => requireWriter({ userId: "u", email: "", displayName: "", roles: [] })).toThrow(BdpmHttpError);
    expect(() => requireWriter({ userId: "u", email: "", displayName: "", roles: ["pm"] })).not.toThrow();
  });

  it("requireRole needs the named role", async () => {
    const { requireRole } = await import("./actor");
    expect(() => requireRole({ userId: "u", email: "", displayName: "", roles: ["pm"] }, "bd")).toThrow(BdpmHttpError);
  });
});
