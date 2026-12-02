import { ApiAuthError } from "@/lib/auth/require-api-session";
import { STAGES } from "./types";
import type { ApiError, Stage } from "./types";
import { BdpmInputError } from "./validate";

export interface DbErrorShape {
  code?: string;
  message: string;
  details?: string | null;
}

export class BdpmDbError extends Error {
  readonly code: string;
  readonly details: string | null;
  constructor(error: DbErrorShape) {
    super(error.message);
    this.name = "BdpmDbError";
    this.code = error.code ?? "";
    this.details = error.details ?? null;
  }
}

export class BdpmHttpError extends Error {
  readonly httpStatus: number;
  readonly body: ApiError;
  constructor(httpStatus: number, body: ApiError) {
    super(body.status);
    this.name = "BdpmHttpError";
    this.httpStatus = httpStatus;
    this.body = body;
  }
}

export interface RouteContext<P> {
  params: Promise<P>;
}

export function ok<T extends object>(payload: T, status = 200): Response {
  return Response.json({ status: "ok", ...payload }, { status });
}

export function created<T extends object>(payload: T): Response {
  return ok(payload, 201);
}

function fail(httpStatus: number, body: ApiError): Response {
  return Response.json(body, { status: httpStatus });
}

export const notFound = (): BdpmHttpError => new BdpmHttpError(404, { status: "not_found" });
export const forbidden = (reason?: string): BdpmHttpError =>
  new BdpmHttpError(403, reason ? { status: "forbidden", reason } : { status: "forbidden" });
export const conflict = (): BdpmHttpError => new BdpmHttpError(409, { status: "conflict" });
export const invalid = (path: string, message: string): BdpmHttpError =>
  new BdpmHttpError(400, { status: "invalid", issues: [{ path, message }] });

function isUnavailable(error: BdpmDbError): boolean {
  return error.code === "" && /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|network/i.test(error.message);
}

function toStage(value: string | null): Stage | null {
  return STAGES.find((stage) => stage === value) ?? null;
}

export function dbErrorToHttp(error: BdpmDbError): BdpmHttpError {
  switch (error.code) {
    case "BD409": {
      const current = toStage(error.details);
      return new BdpmHttpError(409, current ? { status: "conflict", currentStage: current } : { status: "conflict" });
    }
    case "BD422":
      return new BdpmHttpError(422, { status: "illegal_transition", allowed: [] });
    case "BD403":
    case "42501":
      return forbidden();
    case "BD400":
      return error.details ? invalid(error.details, "tidak valid") : invalid("reason", "wajib diisi");
    case "BD423":
      return new BdpmHttpError(422, {
        status: "criteria_unmet",
        missing: (error.details ?? "").split(",").filter((item) => item !== ""),
      });
    case "P0002":
    case "PGRST116":
      return notFound();
    case "23505":
      return conflict();
    case "23503":
      return invalid("", "data terkait tidak ditemukan");
    case "23514":
    case "23502":
    case "22P02":
    case "22007":
    case "22008":
      return invalid("", "data tidak lolos aturan");
    case "PGRST301":
    case "PGRST302":
      return new BdpmHttpError(401, { status: "unauthorized" });
    default:
      if (isUnavailable(error)) return new BdpmHttpError(503, { status: "unavailable" });
      return new BdpmHttpError(500, { status: "error" });
  }
}

export function toResponse(error: unknown): Response {
  if (error instanceof BdpmHttpError) return fail(error.httpStatus, error.body);
  if (error instanceof BdpmInputError) return fail(400, { status: "invalid", issues: error.issues });
  if (error instanceof ApiAuthError) return fail(401, { status: "unauthorized" });
  if (error instanceof Error && error.name === "OpsUnavailableError") return fail(503, { status: "unavailable" });
  if (error instanceof BdpmDbError) {
    const mapped = dbErrorToHttp(error);
    if (mapped.httpStatus === 500) console.error("bdpm db error", error.code);
    return fail(mapped.httpStatus, mapped.body);
  }
  console.error("bdpm route error", error instanceof Error ? error.name : typeof error);
  return fail(500, { status: "error" });
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new BdpmInputError([{ path: "", message: "body harus JSON" }]);
  }
}

export function withErrors<P>(
  handler: (request: Request, context: RouteContext<P>) => Promise<Response>,
): (request: Request, context: RouteContext<P>) => Promise<Response> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      return toResponse(error);
    }
  };
}
