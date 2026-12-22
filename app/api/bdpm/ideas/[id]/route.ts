import { requireBdpmActor, requireRole, requireWriter } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { guardIdea, ideaIdFrom, today } from "@/lib/bdpm/route-kit";
import { deleteIdea, getConfig, getIdeaDetail, updateIdea } from "@/lib/bdpm/repository";
import { parseUpdateIdea } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  const config = await getConfig(db);
  return ok({ idea: await getIdeaDetail(db, ideaId, actor, config, today()) });
});

export const PATCH = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  const input = parseUpdateIdea(await readJson(request));
  await guardIdea(db, actor, ideaId, "ideaPatch");
  await updateIdea(db, ideaId, input);
  const config = await getConfig(db);
  return ok({ idea: await getIdeaDetail(db, ideaId, actor, config, today()) });
});

/** Hapus proyek beserta seluruh isinya. Hanya atasan (diperiksa lagi di database). */
export const DELETE = withErrors<{ id: string }>(async (_request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireRole(actor, "atasan");
  await deleteIdea(db, ideaId);
  return ok({ deleted: ideaId });
});
