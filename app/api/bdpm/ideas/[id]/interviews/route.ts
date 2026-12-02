import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { created, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { createInterview } from "@/lib/bdpm/repository";
import { parseInterview } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseInterview(await readJson(request));
  await guardIdea(db, actor, ideaId, "interviews");
  return created({ interview: await createInterview(db, ideaId, actor, input) });
});
