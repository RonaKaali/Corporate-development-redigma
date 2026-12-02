import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { upsertScqa } from "@/lib/bdpm/repository";
import { parseScqa } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseScqa(await readJson(request));
  await guardIdea(db, actor, ideaId, "scqa");
  return ok({ scqa: await upsertScqa(db, ideaId, actor, input) });
});
