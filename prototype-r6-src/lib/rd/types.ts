/** R&D Tracker prototype r6: domain types. Riski 7-step flow, then phase stepper. */

export type Role = "bd" | "pm" | "atasan" | "anggota";

/** Riski 7-step flow (cut r5). Stage = the step the project is waiting on. */
export type Stage =
  | "ide" // 1 Ide masuk
  | "wawancara" // 2 Wawancara
  | "pilih_brainstorm" // 3 Atasan: ACC ke Brainstorm
  | "brainstorm_scqa" // 4 Brainstorm SCQA
  | "acc_identitas" // 5 ACC atasan + PIC PM, then PIC BD fills Identitas Proyek
  | "perencanaan" // 6 PM task list
  | "pengerjaan" // 7 Pelaksanaan (phase stepper)
  | "selesai"
  | "tidak_dilanjutkan";

export type StepNo = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type PrdStatus = "ide" | "riset" | "prototipe" | "testing" | "selesai" | "ditunda";
export type Priority = "rendah" | "sedang" | "tinggi";
export type Rag = "hijau" | "kuning" | "merah";

export interface Member {
  id: string;
  name: string;
  roles: Role[];
}

export interface Deliverable {
  id: string;
  title: string;
  done: boolean;
  /** "catatan hasil": required when marking done. */
  note: string;
  doneAt: string | null;
  doneBy: string | null;
}

export interface Phase {
  id: string;
  title: string;
  targetDate: string; // YYYY-MM-DD
  deliverables: Deliverable[];
}

export interface ProgressUpdate {
  id: string;
  authorId: string;
  body: string;
  at: string; // ISO datetime
}

export interface WeeklySummary {
  id: string;
  weekStart: string; // Monday YYYY-MM-DD
  summary: string;
  rag: Rag;
  authorId: string;
  at: string;
}

export interface Transition {
  from: Stage | null;
  to: Stage;
  at: string;
  byId: string;
  note: string;
}

export interface Escalation {
  id: string;
  question: string;
  askedById: string;
  at: string;
  status: "terbuka" | "dijawab";
  answer: string;
  answeredById: string | null;
}

export interface ScopeChange {
  id: string;
  description: string;
  costImpactRp: number;
  status: "diajukan" | "disetujui" | "ditolak";
  requestedById: string;
  decidedById: string | null;
  at: string;
}

export interface Closing {
  checklist: { serahTerima: boolean; ujiAkhir: boolean; targetVsAktual: boolean; pelajaran: boolean };
  notes: string;
  /** Closing = one button (PM or BD). No atasan sign-off. */
  closedById: string;
  closedAt: string;
}

export interface Idea {
  bigIdea: string;
  proposer: string;
  division: string;
}

export interface Interview {
  notes: string;
  date: string; // YYYY-MM-DD
  byId: string;
}

export interface Approval {
  byId: string;
  at: string;
}

export interface Pyramid {
  answer: string;
  reasons: string[];
  proofs: string[];
}

export interface Brainstorm {
  mode: "upload" | "web";
  /** Prototype: only the picked file name is kept, no real storage. */
  fileName: string;
  situation: string;
  complication: string;
  question: string;
  answer: string;
  pyramid: Pyramid;
  byId: string;
  at: string;
}

export type ProjectType = "alat_internal" | "sistem_proses" | "produk_jualan";

export interface Identitas {
  name: string;
  type: ProjectType;
  goal: string;
  picId: string;
  proposer: string;
  divisions: string;
  estimate: string;
  budget: string;
  tools: string;
  workflow: string[];
  byId: string;
  at: string;
}

export type TaskStatus = "belum" | "proses" | "selesai";

export interface Task {
  id: string;
  title: string;
  picId: string;
  dueDate: string;
  status: TaskStatus;
}

export interface MeetingNote {
  id: string;
  date: string;
  participants: string;
  summary: string;
  decisions: string;
  byId: string;
  at: string;
}

export interface Project {
  id: string;
  title: string;
  summary: string;
  proposer: string;
  bdId: string;
  atasanId: string;
  picId: string;
  pmId: string | null;
  category: string;
  priority: Priority;
  prdStatus: PrdStatus;
  startDate: string;
  targetDate: string;
  budgetRp: number | null;
  memberIds: string[];
  stage: Stage;
  archived: boolean;
  rag: Rag | null;
  createdAt: string;
  idea: Idea;
  interview: Interview | null;
  brainstormAcc: Approval | null;
  brainstorm: Brainstorm | null;
  pmAcc: Approval | null;
  identitas: Identitas | null;
  tasks: Task[];
  notulensi: MeetingNote[];
  rejection: { step: StepNo; reason: string; at: string } | null;
  phases: Phase[];
  updates: ProgressUpdate[];
  weekly: WeeklySummary[];
  escalations: Escalation[];
  scopeChanges: ScopeChange[];
  closing: Closing | null;
  transitions: Transition[];
}

export interface Db {
  version: 1;
  members: Member[];
  projects: Project[];
}

/** Every mutation returns this. `field` points a validation error at a form field. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string; field?: string };

export type Actor = { memberId: string; roles: Role[] };
