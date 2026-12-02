import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { created, ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { createEscalation, listEscalations } from "@/lib/bdpm/repository";
import { parseEscalation } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { db } = await requireBdpmActor();
  return ok({ escalations: await listEscalations(db, ideaId) });
});

export const POST = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseEscalation(await readJson(request));
  const idea = await guardIdea(db, actor, ideaId, "board");
  return created({ escalation: await createEscalation(db, idea, actor, input) });
});
