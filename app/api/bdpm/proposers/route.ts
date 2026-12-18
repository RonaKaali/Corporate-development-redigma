import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { listProposers } from "@/lib/bdpm/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<Record<string, never>>(async (request) => {
  const { db } = await requireBdpmActor();
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 100);
  return ok({ proposers: await listProposers(db, q) });
});
