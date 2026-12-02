import { requireBdpmActor, requireRole } from "@/lib/bdpm/actor";
import { created, invalid, ok, readJson, withErrors } from "@/lib/bdpm/http";
import { today } from "@/lib/bdpm/route-kit";
import { createIdea, getConfig, getIdeaDetail, listIdeas } from "@/lib/bdpm/repository";
import { STAGES } from "@/lib/bdpm/types";
import type { IdeaStatus, Stage } from "@/lib/bdpm/types";
import { parseCreateIdea } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES: readonly IdeaStatus[] = ["aktif", "tidak_dilanjutkan", "selesai"];

function filterValue<T extends string>(raw: string | null, options: readonly T[], path: string): T | null {
  if (raw === null || raw === "") return null;
  const found = options.find((option) => option === raw);
  if (!found) throw invalid(path, "pilihan tidak dikenal");
  return found;
}

export const GET = withErrors<Record<string, never>>(async (request) => {
  const { db } = await requireBdpmActor();
  const search = new URL(request.url).searchParams;
  const stage = filterValue<Stage>(search.get("stage"), STAGES, "stage");
  const status = filterValue(search.get("status"), STATUSES, "status");
  const config = await getConfig(db);
  return ok({ ideas: await listIdeas(db, { stage, status }, config.rag, today()) });
});

export const POST = withErrors<Record<string, never>>(async (request) => {
  const { actor, db } = await requireBdpmActor();
  requireRole(actor, "bd");
  const input = parseCreateIdea(await readJson(request));
  const id = await createIdea(db, actor, input);
  const config = await getConfig(db);
  return created({ idea: await getIdeaDetail(db, id, actor, config, today()) });
});
