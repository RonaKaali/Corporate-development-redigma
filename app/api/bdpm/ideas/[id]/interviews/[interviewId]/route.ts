import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom } from "@/lib/bdpm/route-kit";
import { updateInterview } from "@/lib/bdpm/repository";
import { parseInterviewPatch, parseUuidParam } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = withErrors<{ id: string; interviewId: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const interviewId = parseUuidParam((await params).interviewId, "interviewId");
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseInterviewPatch(await readJson(request));
  await guardIdea(db, actor, ideaId, "interviews");
  return ok({ interview: await updateInterview(db, ideaId, interviewId, input) });
});
