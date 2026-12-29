import { requireBdpmActor, requireWriter } from "@/lib/bdpm/actor";
import { created, ok, readJson, withErrors } from "@/lib/bdpm/http";
import { createNotulen, listNotulen } from "@/lib/bdpm/repository";
import { parseNotulen } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors(async () => {
  const { db } = await requireBdpmActor();
  return ok(await listNotulen(db));
});

export const POST = withErrors(async (request) => {
  const { actor, db } = await requireBdpmActor();
  requireWriter(actor);
  return created({ notulen: await createNotulen(db, actor, parseNotulen(await readJson(request))) });
});
