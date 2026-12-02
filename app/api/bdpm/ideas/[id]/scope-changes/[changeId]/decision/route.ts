import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { decideScopeChange } from "@/lib/bdpm/repository";
import { parseScopeDecision, parseUuidParam } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrors<{ id: string; changeId: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const changeId = parseUuidParam((await params).changeId, "changeId");
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseScopeDecision(await readJson(request));
  await guardIdea(db, actor, ideaId, "atasanDecision");
  return ok({ scopeChange: await decideScopeChange(db, ideaId, changeId, actor, input) });
});
