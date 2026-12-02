import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { listMembers } from "@/lib/bdpm/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<Record<string, never>>(async () => {
  const { db } = await requireBdpmActor();
  return ok({ members: await listMembers(db) });
});
