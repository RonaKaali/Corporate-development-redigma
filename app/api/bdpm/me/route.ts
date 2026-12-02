import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<Record<string, never>>(async () => {
  const { actor } = await requireBdpmActor();
  return ok({ actor });
});
