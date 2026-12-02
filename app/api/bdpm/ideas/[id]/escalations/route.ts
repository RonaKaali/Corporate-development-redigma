import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { created, ok, readJson, withErrors } from "@/lib/bdpm/http";
import { applyTransitionOr422, guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { getEscalation, listEscalations } from "@/lib/bdpm/repository";
import { parseEscalation } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { db } = await requireBdpmActor();
  return ok({ escalations: await listEscalations(db, ideaId) });
});

// Same atomic path as the `escalate` transition: one RPC writes the stage_transitions
// audit row (from = to) and the escalation assigned to the idea's atasan.
export const POST = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseEscalation(await readJson(request));
  const idea = await guardIdea(db, actor, ideaId, "board");
  const applied = await applyTransitionOr422(db, actor, ideaId, {
    decision: "escalate",
    toStage: idea.currentStage,
    expectedFromStage: idea.currentStage,
    reason: input.question,
  });
  if (!applied.escalationId) throw new Error("escalate transition returned no escalation");
  return created({ escalation: await getEscalation(db, applied.escalationId) });
});
