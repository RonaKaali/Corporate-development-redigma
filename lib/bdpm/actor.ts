import "server-only";
import { requireApiSession } from "@/lib/auth/require-api-session";
import { bdpmDb } from "./db";
import type { BdpmDb } from "./db";
import { forbidden } from "./http";
import { loadMember } from "./repository";
import type { Actor, Role } from "./types";

export interface BdpmSession {
  actor: Actor;
  db: BdpmDb;
}

export async function requireBdpmActor(): Promise<BdpmSession> {
  const { userId } = await requireApiSession();
  const db = await bdpmDb();
  const member = await loadMember(db, userId);
  // Members only. A member with no roles is a reader (see requireWriter).
  if (!member) throw forbidden();
  return { db, actor: { userId, ...member } };
}

export function requireWriter(actor: Actor): void {
  if (actor.roles.length === 0) throw forbidden();
}

export function requireRole(actor: Actor, role: Role): void {
  if (!actor.roles.includes(role)) throw forbidden();
}
