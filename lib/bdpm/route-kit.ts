import "server-only";
import type { BdpmDb } from "./db";
import { writeBlock } from "./guards";
import type { WriteWindow } from "./guards";
import { forbidden, invalid } from "./http";
import { todayWib } from "./rag";
import { getStageContext } from "./repository";
import type { Actor, StageContext } from "./types";
import { parseUuidParam } from "./validate";

export const today = (): string => todayWib(new Date());

/** Optional query filter: missing or "" means no filter; anything else must be one of `options` (400 otherwise). */
export function filterValue<T extends string>(raw: string | null, options: readonly T[], path: string): T | null {
  if (raw === null || raw === "") return null;
  const found = options.find((option) => option === raw);
  if (!found) throw invalid(path, "pilihan tidak dikenal");
  return found;
}

export async function ideaIdFrom(params: Promise<{ id: string }>): Promise<string> {
  return parseUuidParam((await params).id, "id");
}

export async function guardIdea(db: BdpmDb, actor: Actor, ideaId: string, window: WriteWindow): Promise<StageContext> {
  const idea = await getStageContext(db, ideaId);
  const block = writeBlock(window, idea, actor);
  if (block) throw forbidden(block.reason ?? undefined);
  return idea;
}
