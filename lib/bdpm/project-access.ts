import type { Actor, IdeaSummary } from "./types";

/** Boleh mengubah data proyek: proyek masih aktif, dan pengguna atasan atau BD/PM yang ditugaskan. */
export function canEditProject(idea: Pick<IdeaSummary, "status" | "bdId" | "pmId">, actor: Actor): boolean {
  if (idea.status !== "aktif") return false;
  if (actor.roles.includes("atasan")) return true;
  if (actor.roles.includes("bd") && idea.bdId === actor.userId) return true;
  return actor.roles.includes("pm") && idea.pmId === actor.userId;
}

/** Hanya atasan yang boleh menghapus proyek (database memeriksa lagi). */
export function canDeleteProject(actor: Actor): boolean {
  return actor.roles.includes("atasan");
}

export const projectHref = (id: string): string => `/bdpm/proyek/${encodeURIComponent(id)}`;
