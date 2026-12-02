import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom, today } from "@/lib/bdpm/route-kit";
import { getConfig, upsertRagOverride } from "@/lib/bdpm/repository";
import { parseRagOverride } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseRagOverride(await readJson(request));
  await guardIdea(db, actor, ideaId, "board");
  const config = await getConfig(db);
  return ok({ rag: await upsertRagOverride(db, ideaId, actor, input, config.rag, today()) });
});
