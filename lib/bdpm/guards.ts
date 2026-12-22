import type { Actor, Role, Stage, StageContext } from "./types";

export type WriteWindow =
  | "interviews"
  | "scqa"
  | "programDoc"
  | "ideaPatch"
  | "board"
  | "closing"
  | "signOff"
  | "atasanDecision";

export const BOARD_STAGES: readonly Stage[] = ["perencanaan", "pelaksanaan", "pemantauan", "penutupan"];
const ACTIVE_STAGES: readonly Stage[] = [
  "wawancara",
  "saring",
  "validasi_scqa",
  "keputusan",
  "dokumen_kejelasan",
  ...BOARD_STAGES,
];

const WINDOWS: Record<WriteWindow, { roles: readonly Role[]; stages: readonly Stage[] }> = {
  interviews: { roles: ["bd"], stages: ["wawancara", "saring"] },
  scqa: { roles: ["bd"], stages: ["validasi_scqa", "keputusan"] },
  programDoc: { roles: ["bd", "pm"], stages: ["validasi_scqa", "keputusan", "dokumen_kejelasan"] },
  ideaPatch: { roles: ["bd", "pm", "atasan"], stages: ACTIVE_STAGES },
  board: { roles: ["pm"], stages: BOARD_STAGES },
  closing: { roles: ["pm"], stages: ["penutupan"] },
  signOff: { roles: ["atasan"], stages: ["penutupan"] },
  atasanDecision: { roles: ["atasan"], stages: BOARD_STAGES },
};

export type WriteBlock = { reason: "read_only" | "stage_locked" | null };

export function isAssigned(idea: StageContext, actor: Actor, role: Role): boolean {
  if (!actor.roles.includes(role)) return false;
  const assignee = role === "bd" ? idea.bdId : role === "pm" ? idea.pmId : idea.atasanId;
  return assignee === actor.userId;
}

export function writeBlock(window: WriteWindow, idea: StageContext, actor: Actor): WriteBlock | null {
  if (idea.status !== "aktif") return { reason: "read_only" };
  const rule = WINDOWS[window];
  // Atasan boleh mengubah data proyek mana pun (bukan hanya yang ditugaskan kepadanya).
  const anyAtasan = window === "ideaPatch" && actor.roles.includes("atasan");
  if (!anyAtasan && !rule.roles.some((role) => isAssigned(idea, actor, role))) return { reason: null };
  if (!rule.stages.includes(idea.currentStage)) return { reason: "stage_locked" };
  return null;
}
