import { requireBdpmActor, requireRole } from "@/lib/bdpm/actor";
import { ok, readJson, withErrors } from "@/lib/bdpm/http";
import { stopIdea } from "@/lib/bdpm/repository";
import { ideaIdFrom } from "@/lib/bdpm/route-kit";
import { parseStop } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Atasan menyetujui usul stop. Berlaku dari tahap mana pun (database memeriksa lagi). */
export const POST = withErrors<{ id: string }>(async (request, { params }) => {
  const ideaId = await ideaIdFrom(params);
  const { actor, db } = await requireBdpmActor();
  requireRole(actor, "atasan");
  await stopIdea(db, ideaId, parseStop(await readJson(request)).reason);
  return ok({ stopped: ideaId });
});
