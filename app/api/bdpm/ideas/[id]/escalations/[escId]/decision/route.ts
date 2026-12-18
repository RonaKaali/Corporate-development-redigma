import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { decideEscalation } from "@/lib/bdpm/repository";
import { parseEscalationDecision, parseUuidParam } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrors<{ id: string; escId: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const escId = parseUuidParam((await params).escId, "escId");
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseEscalationDecision(await readJson(request));
  await guardIdea(db, actor, ideaId, "atasanDecision");
  return ok({ escalation: await decideEscalation(db, ideaId, escId, actor, input) });
});
