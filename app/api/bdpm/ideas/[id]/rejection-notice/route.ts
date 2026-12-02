import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { ideaIdFrom } from "@/lib/bdpm/route-kit";
import { getRejectionNotice, getStageContext } from "@/lib/bdpm/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { db } = await requireBdpmActor();
  await getStageContext(db, ideaId);
  return ok({ rejectionNotice: await getRejectionNotice(db, ideaId) });
});
