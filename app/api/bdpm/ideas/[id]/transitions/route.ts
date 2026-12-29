import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { BdpmHttpError, ok, readJson, withErrors } from "@/lib/bdpm/http";
import { applyTransitionOr422, ideaIdFrom, today } from "@/lib/bdpm/route-kit";
import {
  getConfig,
  getEscalation,
  getHandover,
  getIdeaDetail,
  getRejectionNotice,
  getTransition,
  listTransitions,
} from "@/lib/bdpm/repository";
import { parseTransition } from "@/lib/bdpm/validate";
import { handoverMissing } from "@/lib/bdpm/workplan";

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
  // Proyek baru selesai bila sudah dipakai user dan perawatannya diserahkan ke Data IT.
  if (input.decision === "close" && input.toStage === "selesai") {
    const missing = handoverMissing(await getHandover(db, ideaId));
    if (missing.length > 0) throw new BdpmHttpError(422, { status: "criteria_unmet", missing });
  }
  const applied = await applyTransitionOr422(db, actor, ideaId, input);
  const config = await getConfig(db);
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
