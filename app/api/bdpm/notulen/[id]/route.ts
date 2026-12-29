import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { deleteNotulen, getNotulen } from "@/lib/bdpm/repository";
import { parseUuidParam } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<{ id: string }>(async (_request, { params }) => {
  const id = parseUuidParam((await params).id, "id");
  const { db } = await requireBdpmActor();
  return ok({ notulen: await getNotulen(db, id) });
});

export const DELETE = withErrors<{ id: string }>(async (_request, { params }) => {
  const id = parseUuidParam((await params).id, "id");
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  await deleteNotulen(db, id);
  return ok({ deleted: id });
});
