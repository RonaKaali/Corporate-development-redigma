import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { signOffClosing } from "@/lib/bdpm/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  await guardIdea(db, actor, ideaId, "signOff");
  return ok({ closing: await signOffClosing(db, ideaId, actor) });
});
