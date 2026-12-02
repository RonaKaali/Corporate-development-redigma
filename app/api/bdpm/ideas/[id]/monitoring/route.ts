import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { ideaIdFrom, today } from "@/lib/bdpm/route-kit";
import { getConfig, getMonitoring, getStageContext } from "@/lib/bdpm/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { db } = await requireBdpmActor();
  await getStageContext(db, ideaId);
  const config = await getConfig(db);
  return ok(await getMonitoring(db, ideaId, config.rag, today()));
});
