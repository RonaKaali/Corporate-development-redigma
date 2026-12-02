import "server-only";
import type { BdpmDb } from "./db";
import { writeBlock } from "./guards";
import type { WriteWindow } from "./guards";
import { forbidden } from "./http";
import { todayWib } from "./rag";
import { getStageContext } from "./repository";
import type { Actor, StageContext } from "./types";
import { parseUuidParam } from "./validate";

export const today = (): string => todayWib(new Date());

export async function ideaIdFrom(params: Promise<{ id: string }>): Promise<string> {
  return parseUuidParam((await params).id, "id");
}

export async function guardIdea(db: BdpmDb, actor: Actor, ideaId: string, window: WriteWindow): Promise<StageContext> {
  const idea = await getStageContext(db, ideaId);
  const block = writeBlock(window, idea, actor);
  if (block) throw forbidden(block.reason ?? undefined);
  return idea;
}
