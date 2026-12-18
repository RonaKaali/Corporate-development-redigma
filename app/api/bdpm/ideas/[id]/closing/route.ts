import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { getClosing, getStageContext, upsertClosing } from "@/lib/bdpm/repository";
import { parseClosing } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { db } = await requireBdpmActor();
  await getStageContext(db, ideaId);
  return ok({ closing: await getClosing(db, ideaId) });
});

export const PUT = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseClosing(await readJson(request));
  await guardIdea(db, actor, ideaId, "closing");
  return ok({ closing: await upsertClosing(db, ideaId, actor, input) });
});
