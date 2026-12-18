import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { upsertProgramDoc } from "@/lib/bdpm/repository";
import { parseProgramDoc } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseProgramDoc(await readJson(request));
  await guardIdea(db, actor, ideaId, "programDoc");
  return ok({ programDoc: await upsertProgramDoc(db, ideaId, actor, input) });
});
