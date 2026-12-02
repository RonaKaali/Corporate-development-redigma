import { describe, expect, it, vi } from "vitest";
import { ApiAuthError } from "@/lib/auth/require-api-session";
import { BdpmDbError, BdpmHttpError, created, ok, readJson, toResponse, withErrors } from "./http";
import { BdpmInputError } from "./validate";

vi.mock("@/lib/auth/require-api-session", () => ({
  ApiAuthError: class ApiAuthError extends Error {},
  requireApiSession: vi.fn(),
}));

async function body(response: Response): Promise<unknown> {
  return response.json();
}

describe("bdpm http", () => {
  it("ok and created wrap payload in the ok envelope", async () => {
    const a = ok({ idea: { id: "1" } });
    expect(a.status).toBe(200);
    expect(await body(a)).toEqual({ status: "ok", idea: { id: "1" } });
    expect(created({ x: 1 }).status).toBe(201);
  });

  it("maps auth, input and http errors", async () => {
    const auth = toResponse(new ApiAuthError());
    expect(auth.status).toBe(401);
    expect(await body(auth)).toEqual({ status: "unauthorized" });
    const input = toResponse(new BdpmInputError([{ path: "title", message: "wajib diisi" }]));
    expect(input.status).toBe(400);
    expect(await body(input)).toEqual({ status: "invalid", issues: [{ path: "title", message: "wajib diisi" }] });
    const locked = toResponse(new BdpmHttpError(403, { status: "forbidden", reason: "stage_locked" }));
    expect(locked.status).toBe(403);
    expect(await body(locked)).toEqual({ status: "forbidden", reason: "stage_locked" });
  });

  it.each([
    ["BD409", "pelaksanaan", 409, { status: "conflict", currentStage: "pelaksanaan" }],
    ["BD422", undefined, 422, { status: "illegal_transition", allowed: [] }],
    ["BD403", undefined, 403, { status: "forbidden" }],
    ["42501", undefined, 403, { status: "forbidden" }],
    ["BD400", undefined, 400, { status: "invalid", issues: [{ path: "reason", message: "wajib diisi" }] }],
    ["BD400", "atasanId", 400, { status: "invalid", issues: [{ path: "atasanId", message: "tidak valid" }] }],
    ["BD423", "scqa.situation,scqa.answer", 422, { status: "criteria_unmet", missing: ["scqa.situation", "scqa.answer"] }],
    ["P0002", undefined, 404, { status: "not_found" }],
    ["PGRST116", undefined, 404, { status: "not_found" }],
    ["23505", undefined, 409, { status: "conflict" }],
    ["23503", undefined, 400, { status: "invalid", issues: [{ path: "", message: "data terkait tidak ditemukan" }] }],
    ["23514", undefined, 400, { status: "invalid", issues: [{ path: "", message: "data tidak lolos aturan" }] }],
    ["PGRST301", undefined, 401, { status: "unauthorized" }],
  ])("maps db code %s", async (code, details, status, expected) => {
    const response = toResponse(new BdpmDbError({ code, message: "x", details: details ?? null }));
    expect(response.status).toBe(status);
    expect(await body(response)).toEqual(expected);
  });

  it("maps fetch failures to 503 and unknown errors to 500 without leaking messages", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const down = toResponse(new BdpmDbError({ message: "TypeError: fetch failed", code: "" }));
    expect(down.status).toBe(503);
    expect(await body(down)).toEqual({ status: "unavailable" });
    const legacy = new Error("x");
    legacy.name = "OpsUnavailableError";
    const legacyResponse = toResponse(legacy);
    expect(legacyResponse.status).toBe(500);
    expect(await body(legacyResponse)).toEqual({ status: "error" });
    const boom = toResponse(new Error("secret detail"));
    expect(boom.status).toBe(500);
    expect(await body(boom)).toEqual({ status: "error" });
    spy.mockRestore();
  });

  it("readJson rejects bad JSON as invalid", async () => {
    const request = new Request("http://x/api", { method: "POST", body: "{bad" });
    await expect(readJson(request)).rejects.toBeInstanceOf(BdpmInputError);
    const good = new Request("http://x/api", { method: "POST", body: '{"a":1}' });
    expect(await readJson(good)).toEqual({ a: 1 });
  });

  it("withErrors turns a thrown error into a response", async () => {
    const handler = withErrors(async () => {
      throw new BdpmHttpError(404, { status: "not_found" });
    });
    const response = await handler(new Request("http://x"), { params: Promise.resolve({}) });
    expect(response.status).toBe(404);
  });
});
