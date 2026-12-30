import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { created, ok, readJson, withErrors } from "@/lib/bdpm/http";
import { createFollowUp, listFollowUps } from "@/lib/bdpm/repository";
import { parseFollowUp } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async () => {
  const { db } = await requireBdpmActor();
  return ok(await listFollowUps(db));
});

export const POST = withErrors(async (request) => {
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  return created({ followUp: await createFollowUp(db, actor, parseFollowUp(await readJson(request))) });
});
