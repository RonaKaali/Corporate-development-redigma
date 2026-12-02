import { STAGES, type Actor, type IdeaStatus, type Role, type Stage } from "./types";

// Client mirror of the contract edit windows (api-contract.md section 6). The server stays the authority.
export type Section =
  | "interview"
  | "scqa"
  | "programDoc"
  | "assignPm"
  | "board"
  | "closing"
  | "signOff"
  | "escalationCreate"
  | "escalationDecision"
  | "scopeCreate"
  | "scopeDecision";

type IdeaRef = { currentStage: Stage; status: IdeaStatus; bdId: string; pmId: string | null; atasanId: string };

const EXECUTION: Stage[] = ["perencanaan", "pelaksanaan", "pemantauan", "penutupan"];

const WINDOWS: Record<Section, { roles: Role[]; stages: Stage[] | "non_terminal" }> = {
  interview: { roles: ["bd"], stages: ["wawancara", "saring"] },
  scqa: { roles: ["bd"], stages: ["validasi_scqa", "keputusan"] },
  programDoc: { roles: ["bd", "pm"], stages: ["validasi_scqa", "keputusan", "dokumen_kejelasan"] },
  assignPm: { roles: ["bd", "atasan"], stages: "non_terminal" },
  board: { roles: ["pm"], stages: EXECUTION },
  escalationCreate: { roles: ["pm"], stages: ["pelaksanaan", "pemantauan"] },
  escalationDecision: { roles: ["atasan"], stages: EXECUTION },
  scopeCreate: { roles: ["pm"], stages: EXECUTION },
  scopeDecision: { roles: ["atasan"], stages: EXECUTION },
  closing: { roles: ["pm"], stages: ["penutupan"] },
  signOff: { roles: ["atasan"], stages: ["penutupan"] },
};

function holds(role: Role, idea: IdeaRef, actor: Actor): boolean {
  if (!actor.roles.includes(role)) return false;
  if (role === "bd") return actor.userId === idea.bdId;
  if (role === "atasan") return actor.userId === idea.atasanId;
  return idea.pmId !== null && actor.userId === idea.pmId;
}

export function canEdit(section: Section, idea: IdeaRef, actor: Actor): boolean {
  if (idea.status !== "aktif") return false;
  const window = WINDOWS[section];
  const inStage = window.stages === "non_terminal" || window.stages.includes(idea.currentStage);
  return inStage && window.roles.some((role) => holds(role, idea, actor));
}

export function canDecideScope(idea: IdeaRef, actor: Actor, change: { status: string }): boolean {
  return change.status === "diajukan" && canEdit("scopeDecision", idea, actor);
}

export function canDecideEscalation(idea: IdeaRef, actor: Actor, esc: { status: string; assigneeId: string }): boolean {
  return esc.status === "terbuka" && esc.assigneeId === actor.userId && canEdit("escalationDecision", idea, actor);
}

const VISIBLE_FROM: Record<"scqa" | "programDoc" | "board" | "monitoring" | "scope" | "closing", Stage> = {
  scqa: "validasi_scqa",
  programDoc: "validasi_scqa",
  board: "perencanaan",
  monitoring: "pelaksanaan",
  scope: "perencanaan",
  closing: "penutupan",
};

/** Section is part of the flow at this stage. Rejected ideas show only what was filled before. */
export function visibleFrom(section: keyof typeof VISIBLE_FROM, stage: Stage): boolean {
  if (stage === "tidak_dilanjutkan") return false;
  return STAGES.indexOf(stage) >= STAGES.indexOf(VISIBLE_FROM[section]);
}
