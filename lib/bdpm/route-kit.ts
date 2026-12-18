import "server-only";
import type { BdpmDb } from "./db";
import { writeBlock } from "./guards";
import type { WriteWindow } from "./guards";
import { BdpmDbError, BdpmHttpError, forbidden, invalid } from "./http";
import { todayWib } from "./rag";
import { applyTransition, getConfig, getStageContext } from "./repository";
import type { AppliedTransition } from "./repository";
import { allowedActions } from "./stage-machine";
import type { Actor, StageContext, TransitionInput } from "./types";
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

/** Runs bdpm.apply_transition; BD422 becomes 422 illegal_transition with the caller's allowed actions. */
export async function applyTransitionOr422(db: BdpmDb, actor: Actor, ideaId: string, input: TransitionInput): Promise<AppliedTransition> {
  try {
    return await applyTransition(db, ideaId, input);
  } catch (error) {
    if (error instanceof BdpmDbError && error.code === "BD422") {
      const [config, idea] = await Promise.all([getConfig(db), getStageContext(db, ideaId)]);
      throw new BdpmHttpError(422, { status: "illegal_transition", allowed: allowedActions(idea, actor, config.criteria) });
    }
    throw error;
  }
}
