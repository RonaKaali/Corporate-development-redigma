import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { BdpmDbError, BdpmHttpError, ok, readJson, withErrors } from "@/lib/bdpm/http";
import { ideaIdFrom, today } from "@/lib/bdpm/route-kit";
import {
  applyTransition,
  getConfig,
  getEscalation,
  getIdeaDetail,
  getRejectionNotice,
  getStageContext,
  getTransition,
  listTransitions,
} from "@/lib/bdpm/repository";
import { allowedActions } from "@/lib/bdpm/stage-machine";
import { parseTransition } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { db } = await requireBdpmActor();
  return ok({ transitions: await listTransitions(db, ideaId) });
});

export const POST = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseTransition(await readJson(request));
  const config = await getConfig(db);
  let applied;
  try {
    applied = await applyTransition(db, ideaId, input);
  } catch (error) {
    if (error instanceof BdpmDbError && error.code === "BD422") {
      const idea = await getStageContext(db, ideaId);
      throw new BdpmHttpError(422, { status: "illegal_transition", allowed: allowedActions(idea, actor, config.criteria) });
    }
    throw error;
  }
  const [idea, transition] = await Promise.all([
    getIdeaDetail(db, ideaId, actor, config, today()),
    getTransition(db, applied.transitionId),
  ]);
  const rejectionNotice = applied.rejectionNoticeId ? await getRejectionNotice(db, ideaId) : null;
  const escalation = applied.escalationId ? await getEscalation(db, applied.escalationId) : null;
  return ok({
    idea,
    transition,
    ...(rejectionNotice ? { rejectionNotice } : {}),
    ...(escalation ? { escalation } : {}),
  });
});
