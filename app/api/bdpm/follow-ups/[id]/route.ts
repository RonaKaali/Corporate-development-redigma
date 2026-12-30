import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { updateFollowUp } from "@/lib/bdpm/repository";
import { parseFollowUpPatch, parseUuidParam } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Yang ditugasi boleh menandai selesai walau tanpa peran; batas lainnya dijaga database. */
export const PATCH = withErrors<{ id: string }>(async (request, { params }) => {
  const id = parseUuidParam((await params).id, "id");
  const { actor, db } = await requireBdpmActor();
  return ok({ followUp: await updateFollowUp(db, actor, id, parseFollowUpPatch(await readJson(request))) });
});
