import type { Actor, Closing, Db, Phase, PrdStatus, Priority, Project, ProjectType, Rag, Result, Role, Stage, StepNo, TaskStatus } from "./types";
import { APPROVER_ROLE, ARCHIVE_ONLY_TERMINAL, BRAINSTORM_ROLE, CATEGORIES, CLOSING_CHECKLIST, CLOSING_REQUIRES_ALL_PHASES, CLOSING_ROLES, IDEA_ROLES, IDENTITAS_ROLE, INTERVIEW_ROLE, LIMITS, PHASE_TEMPLATE, PRD_STATUS_MODE, PRD_STATUS_ORDER, PROJECT_TYPE_LABELS, TASK_ROLE, UNSET_CATEGORY } from "./config";
import { pipelineStageOf, type PipelineStage } from "./pipeline";

export const STAGE_LABELS: Record<Stage, string> = {
  ide: "Ide masuk",
  wawancara: "Wawancara",
  pilih_brainstorm: "Pilih untuk brainstorm",
  brainstorm_scqa: "Brainstorm SCQA",
  acc_identitas: "ACC + Identitas proyek",
  perencanaan: "Perencanaan",
  pengerjaan: "Pelaksanaan",
  selesai: "Selesai",
  tidak_dilanjutkan: "Tidak dilanjutkan",
};

/** Step number (1-7) per stage. Closed and no-go have none. */
export const STEP_OF: Partial<Record<Stage, StepNo>> = {
  ide: 1,
  wawancara: 2,
  pilih_brainstorm: 3,
  brainstorm_scqa: 4,
  acc_identitas: 5,
  perencanaan: 6,
  pengerjaan: 7,
};

export const FLOW_STAGES: Stage[] = ["ide", "wawancara", "pilih_brainstorm", "brainstorm_scqa", "acc_identitas", "perencanaan", "pengerjaan"];

export const PRD_STATUS_LABELS: Record<PrdStatus, string> = {
  ide: "Ide",
  riset: "Riset",
  prototipe: "Prototipe",
  testing: "Testing",
  selesai: "Selesai",
  ditunda: "Ditunda",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  rendah: "Rendah",
  sedang: "Sedang",
  tinggi: "Tinggi",
};

export const RAG_LABELS: Record<Rag, string> = {
  hijau: "Hijau",
  kuning: "Kuning",
  merah: "Merah",
};

export const ROLE_LABELS: Record<Role, string> = {
  bd: "BD",
  pm: "PM",
  atasan: "Atasan",
  anggota: "Anggota",
};

export function stageTitle(stage: Stage): string {
  const step = STEP_OF[stage];
  const label = STAGE_LABELS[stage];
  return step ? `${step} ${label}` : label;
}

export function todayStr(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [yStr, mStr, dStr] = s.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function addDays(dateStr: string, n: number): string {
  if (!isValidDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m! - 1, d);
  date.setDate(date.getDate() + n);
  return todayStr(date);
}

export function daysBetween(from: string, to: string): number {
  if (!isValidDate(from) || !isValidDate(to)) return 0;
  const [fy, fm, fd] = from.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = to.split("-").map(Number) as [number, number, number];
  const fDate = new Date(fy, fm! - 1, fd);
  const tDate = new Date(ty, tm! - 1, td);
  const diffTime = tDate.getTime() - fDate.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

export function isMonday(dateStr: string): boolean {
  if (!isValidDate(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number) as [number, number, number];
  const date = new Date(y, m! - 1, d);
  return date.getDay() === 1;
}

export function phaseComplete(p: Phase): boolean {
  if (p.deliverables.length === 0) return false;
  return p.deliverables.every((d) => d.done);
}

export function phaseStates(project: Project): ("selesai" | "aktif" | "terkunci")[] {
  const phases = project.phases;
  if (phases.length === 0) return [];
  let foundActive = false;
  return phases.map((p) => {
    if (phaseComplete(p)) return "selesai";
    if (!foundActive) {
      foundActive = true;
      return "aktif";
    }
    return "terkunci";
  });
}

export function activePhase(project: Project): Phase | null {
  if (project.stage !== "pengerjaan") return null;
  const states = phaseStates(project);
  const idx = states.findIndex((s) => s === "aktif");
  return idx >= 0 && project.phases[idx] ? project.phases[idx] : null;
}

export function allPhasesComplete(project: Project): boolean {
  if (project.phases.length === 0) return false;
  return project.phases.every((p) => phaseComplete(p));
}

export function progressPct(project: Project): number {
  if (project.stage === "selesai") return 100;
  const allDelivs = project.phases.flatMap((p) => p.deliverables);
  if (allDelivs.length === 0) return 0;
  const doneCount = allDelivs.filter((d) => d.done).length;
  return Math.round((doneCount / allDelivs.length) * 100);
}

export function isLate(project: Project, now: Date): boolean {
  if (project.stage === "selesai" || project.stage === "tidak_dilanjutkan") return false;
  const today = todayStr(now);
  return project.targetDate < today;
}

export function daysLeft(project: Project, now: Date): number {
  const today = todayStr(now);
  return daysBetween(today, project.targetDate);
}

export function prdStatusOf(project: Project): PrdStatus {
  if (PRD_STATUS_MODE === "manual") return project.prdStatus;
  if (project.stage === "tidak_dilanjutkan") return "ditunda";
  if (project.stage === "selesai") return "selesai";
  if (["ide", "wawancara", "pilih_brainstorm", "brainstorm_scqa", "acc_identitas", "perencanaan"].includes(project.stage)) {
    return "ide";
  }
  const ap = activePhase(project);
  if (!ap) {
    if (allPhasesComplete(project)) return "testing";
    return "riset";
  }
  const idx = project.phases.findIndex((p) => p.id === ap.id);
  if (idx === 0) return "riset";
  if (idx === 1) return "prototipe";
  return "testing";
}

export function memberName(db: Db, id: string | null): string {
  if (!id) return "-";
  const m = db.members.find((mem) => mem.id === id);
  return m ? m.name : "-";
}

export function hasRole(db: Db, memberId: string, role: Role): boolean {
  const m = db.members.find((mem) => mem.id === memberId);
  return m ? m.roles.includes(role) : false;
}

export function can(actor: Actor, roles: Role[]): boolean {
  return actor.roles.some((r) => roles.includes(r));
}

export const SEED_IDS = Array.from({ length: 15 }, (_, i) => `p-${String(i + 1).padStart(3, "0")}`);

export const NEW_ID_SLOTS = Array.from({ length: 30 }, (_, i) => `p-${101 + i}`);

export const ALL_PROJECT_IDS = [...SEED_IDS, ...NEW_ID_SLOTS];

export function nextFreeId(db: Db): string | null {
  const used = new Set(db.projects.map((p) => p.id));
  for (const id of ALL_PROJECT_IDS) {
    if (!used.has(id)) return id;
  }
  return null;
}

export function actingMember(db: Db, actor: Actor, role: Role, fallback: string): string {
  if (hasRole(db, actor.memberId, role)) return actor.memberId;
  return fallback;
}

/** Project list "Langkah" filter: "semua", a step stage, selesai or tidak_dilanjutkan. */
export type GateFilter = "semua" | Stage;

export function stageMatchesGate(stage: Stage, gate: GateFilter): boolean {
  return gate === "semua" || stage === gate;
}

export function applyTemplate(startDate: string, idPrefix: string): Phase[] {
  return PHASE_TEMPLATE.map((pt, pIdx) => {
    const phId = `${idPrefix}-ph${pIdx + 1}`;
    const targetDate = addDays(startDate, pt.days);
    return {
      id: phId,
      title: pt.title,
      targetDate,
      deliverables: pt.deliverables.map((dTitle, dIdx) => ({
        id: `${phId}-d${dIdx + 1}`,
        title: dTitle,
        done: false,
        note: "",
        doneAt: null,
        doneBy: null,
      })),
    };
  });
}

function checkProjectExists(db: Db, id: string): Project | null {
  return db.projects.find((p) => p.id === id) || null;
}

const NO_ROLE = "Peranmu tidak bisa melakukan ini.";
const NOT_FOUND = "Proyek tidak ditemukan.";

function wrongStage(p: Project): Result<never> {
  return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
}

/** Clone the db, run `fn` on the cloned project, return the new db. */
function edit(db: Db, id: string, fn: (np: Project) => void): Db {
  const next = structuredClone(db);
  const np = next.projects.find((x) => x.id === id)!;
  fn(np);
  return next;
}

function move(np: Project, to: Stage, byId: string, at: string, note: string): void {
  np.transitions.push({ from: np.stage, to, at, byId, note });
  np.stage = to;
}

function reject(np: Project, step: StepNo, reason: string, byId: string, at: string): void {
  np.rejection = { step, reason, at };
  np.prdStatus = "ditunda";
  move(np, "tidak_dilanjutkan", byId, at, reason);
}

function deriveTitle(bigIdea: string): string {
  const firstLine = bigIdea.trim().split(/\n/)[0] ?? "";
  return firstLine.length > 80 ? `${firstLine.slice(0, 77).trimEnd()}...` : firstLine;
}

export interface IdeaInput {
  bigIdea: string;
  proposer: string;
  division: string;
}

/** 1 Ide masuk: only "Ide besar" + "Pengusul" (+ optional divisi). */
export function createIdea(db: Db, actor: Actor, input: IdeaInput, now: Date): Result<{ db: Db; id: string }> {
  if (!can(actor, IDEA_ROLES)) return { ok: false, error: NO_ROLE };
  const bigIdea = input.bigIdea.trim();
  const proposer = input.proposer.trim();
  if (!bigIdea) return { ok: false, error: "Ide besar wajib diisi.", field: "bigIdea" };
  if (bigIdea.length > LIMITS.summary) return { ok: false, error: `Ide besar maksimal ${LIMITS.summary} karakter.`, field: "bigIdea" };
  if (!proposer) return { ok: false, error: "Pengusul wajib diisi.", field: "proposer" };
  if (proposer.length > LIMITS.title) return { ok: false, error: `Pengusul maksimal ${LIMITS.title} karakter.`, field: "proposer" };
  const id = nextFreeId(db);
  if (!id) return { ok: false, error: "Slot ide baru di prototipe sudah penuh. Kosongkan data dulu." };

  const at = now.toISOString();
  const today = todayStr(now);
  const bd = db.members.find((m) => m.roles.includes("bd"))?.id ?? actor.memberId;
  const atasan = db.members.find((m) => m.roles.includes("atasan"))?.id ?? actor.memberId;
  const project: Project = {
    id,
    title: deriveTitle(bigIdea),
    summary: bigIdea,
    proposer,
    bdId: bd,
    atasanId: atasan,
    picId: bd,
    pmId: null,
    category: UNSET_CATEGORY,
    priority: "sedang",
    prdStatus: "ide",
    startDate: today,
    targetDate: addDays(today, 90),
    budgetRp: null,
    memberIds: [bd],
    stage: "ide",
    archived: false,
    rag: null,
    createdAt: at,
    idea: { bigIdea, proposer, division: input.division.trim() },
    interview: null,
    brainstormAcc: null,
    brainstorm: null,
    pmAcc: null,
    identitas: null,
    tasks: [],
    notulensi: [],
    rejection: null,
    phases: [],
    updates: [],
    weekly: [],
    escalations: [],
    scopeChanges: [],
    closing: null,
    transitions: [{ from: null, to: "ide", at, byId: actor.memberId, note: "Ide masuk" }],
  };
  const next = structuredClone(db);
  next.projects.push(project);
  return { ok: true, value: { db: next, id } };
}

/** 1 -> 2: BD picks the idea up for a follow-up interview with the pengusul. */
export function startInterview(db: Db, actor: Actor, id: string, now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [INTERVIEW_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "ide") return wrongStage(p);
  return { ok: true, value: edit(db, id, (np) => move(np, "wawancara", actor.memberId, now.toISOString(), "Mulai wawancara pengusul")) };
}

/** 2 Wawancara: notes + date, result lanjut / no-go. */
export function submitInterview(
  db: Db,
  actor: Actor,
  id: string,
  input: { notes: string; date: string },
  result: "lanjut" | "no_go",
  reason: string,
  now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [INTERVIEW_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "wawancara") return wrongStage(p);
  const notes = input.notes.trim();
  if (!notes) return { ok: false, error: "Catatan wawancara wajib diisi.", field: "notes" };
  if (notes.length > LIMITS.longText) return { ok: false, error: `Catatan maksimal ${LIMITS.longText} karakter.`, field: "notes" };
  if (!isValidDate(input.date)) return { ok: false, error: "Tanggal wawancara wajib diisi.", field: "date" };
  if (input.date > todayStr(now)) return { ok: false, error: "Tanggal wawancara tidak boleh di masa depan.", field: "date" };
  if (result === "no_go" && !reason.trim()) return { ok: false, error: "Alasan no-go wajib diisi.", field: "reason" };
  const at = now.toISOString();
  return {
    ok: true,
    value: edit(db, id, (np) => {
      np.interview = { notes, date: input.date, byId: actor.memberId };
      if (result === "no_go") reject(np, 2, reason.trim(), actor.memberId, at);
      else move(np, "pilih_brainstorm", actor.memberId, at, "Wawancara selesai, lanjut");
    }),
  };
}

/** 3 Atasan: ACC ke Brainstorm / tunda / tolak. Tunda keeps the step and sets PRD status Ditunda. */
export function decideBrainstorm(
  db: Db,
  actor: Actor,
  id: string,
  decision: "acc" | "tunda" | "tolak",
  reason: string,
  now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [APPROVER_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "pilih_brainstorm") return wrongStage(p);
  if (decision !== "acc" && !reason.trim()) return { ok: false, error: "Alasan wajib diisi.", field: "reason" };
  const at = now.toISOString();
  return {
    ok: true,
    value: edit(db, id, (np) => {
      if (decision === "acc") {
        np.brainstormAcc = { byId: actor.memberId, at };
        if (np.prdStatus === "ditunda") np.prdStatus = "ide";
        move(np, "brainstorm_scqa", actor.memberId, at, "ACC ke Brainstorm");
      } else if (decision === "tunda") {
        np.prdStatus = "ditunda";
        np.transitions.push({ from: np.stage, to: np.stage, at, byId: actor.memberId, note: `Ditunda: ${reason.trim()}` });
      } else {
        reject(np, 3, reason.trim(), actor.memberId, at);
      }
    }),
  };
}

export interface BrainstormInput {
  mode: "upload" | "web";
  fileName: string;
  situation: string;
  complication: string;
  question: string;
  answer: string;
  pyramidAnswer: string;
  reasons: string;
  proofs: string;
}

function lines(s: string): string[] {
  return s
    .split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** 4 Brainstorm SCQA: upload the filled template (file name only) OR fill SCQA + pyramid in-web. */
export function submitBrainstorm(db: Db, actor: Actor, id: string, input: BrainstormInput, now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [BRAINSTORM_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "brainstorm_scqa") return wrongStage(p);
  if (input.mode === "upload") {
    const name = input.fileName.trim();
    if (!name) return { ok: false, error: "Pilih file template yang sudah diisi.", field: "file" };
    if (!/\.(docx?|pdf)$/i.test(name)) return { ok: false, error: "Format file harus .docx, .doc, atau .pdf.", field: "file" };
  } else {
    const req: [keyof BrainstormInput, string][] = [
      ["situation", "Situation"],
      ["complication", "Complication"],
      ["question", "Question"],
      ["answer", "Answer"],
      ["pyramidAnswer", "Jawaban utama"],
    ];
    for (const [k, label] of req) {
      const v = String(input[k]).trim();
      if (!v) return { ok: false, error: `${label} wajib diisi.`, field: k };
      if (v.length > LIMITS.longText) return { ok: false, error: `${label} maksimal ${LIMITS.longText} karakter.`, field: k };
    }
    if (lines(input.reasons).length === 0) return { ok: false, error: "Tulis minimal satu alasan.", field: "reasons" };
    if (lines(input.proofs).length === 0) return { ok: false, error: "Tulis minimal satu bukti.", field: "proofs" };
  }
  const at = now.toISOString();
  const web = input.mode === "web";
  return {
    ok: true,
    value: edit(db, id, (np) => {
      np.brainstorm = {
        mode: input.mode,
        fileName: web ? "" : input.fileName.trim(),
        situation: web ? input.situation.trim() : "",
        complication: web ? input.complication.trim() : "",
        question: web ? input.question.trim() : "",
        answer: web ? input.answer.trim() : "",
        pyramid: web
          ? { answer: input.pyramidAnswer.trim(), reasons: lines(input.reasons), proofs: lines(input.proofs) }
          : { answer: "", reasons: [], proofs: [] },
        byId: actor.memberId,
        at,
      };
      move(np, "acc_identitas", actor.memberId, at, web ? "SCQA diisi di web" : `SCQA diunggah: ${input.fileName.trim()}`);
    }),
  };
}

/** 5a Atasan ACC next stage + picks PIC PM (or tolak). */
export function approveWithPm(
  db: Db,
  actor: Actor,
  id: string,
  decision: "acc" | "tolak",
  pmId: string,
  reason: string,
  now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [APPROVER_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "acc_identitas" || p.pmAcc) return wrongStage(p);
  const at = now.toISOString();
  if (decision === "tolak") {
    if (!reason.trim()) return { ok: false, error: "Alasan wajib diisi.", field: "reason" };
    return { ok: true, value: edit(db, id, (np) => reject(np, 5, reason.trim(), actor.memberId, at)) };
  }
  if (!pmId || !hasRole(db, pmId, "pm")) return { ok: false, error: "Pilih PIC PM.", field: "pmId" };
  return {
    ok: true,
    value: edit(db, id, (np) => {
      np.pmAcc = { byId: actor.memberId, at };
      np.pmId = pmId;
      if (!np.memberIds.includes(pmId)) np.memberIds.push(pmId);
      np.transitions.push({ from: np.stage, to: np.stage, at, byId: actor.memberId, note: `ACC atasan, PIC PM ${memberName(db, pmId)}` });
    }),
  };
}

export interface IdentitasInput {
  name: string;
  type: ProjectType | "";
  goal: string;
  picId: string;
  proposer: string;
  divisions: string;
  estimate: string;
  budget: string;
  tools: string;
  workflow: string[];
}

/** 5b PIC BD fills Identitas Proyek + alur kerja besar, then the project moves to 6 Perencanaan. */
export function submitIdentitas(db: Db, actor: Actor, id: string, input: IdentitasInput, now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [IDENTITAS_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "acc_identitas") return wrongStage(p);
  if (!p.pmAcc) return { ok: false, error: "Tunggu ACC atasan dan PIC PM dulu." };
  const text: [keyof IdentitasInput, string][] = [
    ["name", "Nama proyek"],
    ["goal", "Product goal"],
    ["proposer", "Pengusul"],
    ["divisions", "Divisi yang terlibat"],
    ["estimate", "Estimasi waktu"],
    ["budget", "Kebutuhan anggaran"],
    ["tools", "Alat/perlengkapan"],
  ];
  for (const [k, label] of text) {
    const v = String(input[k]).trim();
    if (!v) return { ok: false, error: `${label} wajib diisi.`, field: k };
    const max = k === "name" ? LIMITS.title : LIMITS.longText;
    if (v.length > max) return { ok: false, error: `${label} maksimal ${max} karakter.`, field: k };
  }
  if (!input.type) return { ok: false, error: "Pilih jenis proyek.", field: "type" };
  if (!input.picId || !db.members.some((m) => m.id === input.picId)) return { ok: false, error: "Pilih PIC proyek.", field: "picId" };
  const workflow = input.workflow.map((s) => s.trim()).filter(Boolean);
  if (workflow.length < 2) return { ok: false, error: "Alur kerja besar minimal 2 langkah.", field: "workflow" };
  if (workflow.length > LIMITS.workflowRows) return { ok: false, error: `Alur kerja besar maksimal ${LIMITS.workflowRows} langkah.`, field: "workflow" };
  const type = input.type;
  const at = now.toISOString();
  const budgetDigits = input.budget.replace(/[^\d]/g, "");
  return {
    ok: true,
    value: edit(db, id, (np) => {
      np.identitas = {
        name: input.name.trim(),
        type,
        goal: input.goal.trim(),
        picId: input.picId,
        proposer: input.proposer.trim(),
        divisions: input.divisions.trim(),
        estimate: input.estimate.trim(),
        budget: input.budget.trim(),
        tools: input.tools.trim(),
        workflow,
        byId: actor.memberId,
        at,
      };
      np.title = input.name.trim();
      np.category = PROJECT_TYPE_LABELS[type];
      np.picId = input.picId;
      np.proposer = input.proposer.trim();
      np.budgetRp = budgetDigits ? Number(budgetDigits) : null;
      if (!np.memberIds.includes(input.picId)) np.memberIds.push(input.picId);
      move(np, "perencanaan", actor.memberId, at, "Identitas proyek lengkap");
    }),
  };
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { belum: "Belum", proses: "Proses", selesai: "Selesai" };

/** 6 Perencanaan: PIC PM breaks the project into small tasks. Allowed in 6 and 7. */
export function addTask(db: Db, actor: Actor, id: string, input: { title: string; picId: string; dueDate: string }, _now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [TASK_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") return wrongStage(p);
  const title = input.title.trim();
  if (!title) return { ok: false, error: "Judul tugas wajib diisi.", field: "title" };
  if (title.length > LIMITS.title) return { ok: false, error: `Judul maksimal ${LIMITS.title} karakter.`, field: "title" };
  if (!input.picId || !db.members.some((m) => m.id === input.picId)) return { ok: false, error: "Pilih PIC tugas.", field: "picId" };
  if (!isValidDate(input.dueDate)) return { ok: false, error: "Target tanggal wajib diisi.", field: "dueDate" };
  return {
    ok: true,
    value: edit(db, id, (np) => {
      const n = np.tasks.reduce((m, t) => Math.max(m, Number(t.id.split("-t")[1] ?? 0)), 0) + 1;
      np.tasks.push({ id: `${np.id}-t${n}`, title, picId: input.picId, dueDate: input.dueDate, status: "belum" });
    }),
  };
}

export function setTaskStatus(db: Db, actor: Actor, id: string, taskId: string, status: TaskStatus, _now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, ["pm", "anggota"])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") return wrongStage(p);
  if (!p.tasks.some((t) => t.id === taskId)) return { ok: false, error: "Tugas tidak ditemukan." };
  return { ok: true, value: edit(db, id, (np) => { np.tasks.find((t) => t.id === taskId)!.status = status; }) };
}

export function removeTask(db: Db, actor: Actor, id: string, taskId: string, _now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [TASK_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") return wrongStage(p);
  return { ok: true, value: edit(db, id, (np) => { np.tasks = np.tasks.filter((t) => t.id !== taskId); }) };
}

/** 6 -> 7: needs at least one task. Applies the phase template from today. */
export function startPelaksanaan(db: Db, actor: Actor, id: string, now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, [TASK_ROLE])) return { ok: false, error: NO_ROLE };
  if (p.stage !== "perencanaan") return wrongStage(p);
  if (p.tasks.length === 0) return { ok: false, error: "Tambahkan minimal satu tugas dulu." };
  const at = now.toISOString();
  return {
    ok: true,
    value: edit(db, id, (np) => {
      const today = todayStr(now);
      if (np.phases.length === 0) np.phases = applyTemplate(today, np.id);
      np.startDate = today;
      const last = np.phases[np.phases.length - 1];
      if (last) np.targetDate = last.targetDate;
      if (np.prdStatus === "ide") np.prdStatus = "riset";
      move(np, "pengerjaan", actor.memberId, at, "Mulai pelaksanaan");
    }),
  };
}

/** Notulensi: meeting notes per project, any step except closed/no-go. */
export function addNotulensi(
  db: Db,
  actor: Actor,
  id: string,
  input: { date: string; participants: string; summary: string; decisions: string },
  now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: NOT_FOUND };
  if (!can(actor, ["bd", "pm", "atasan"])) return { ok: false, error: NO_ROLE };
  if (!isValidDate(input.date)) return { ok: false, error: "Tanggal rapat wajib diisi.", field: "date" };
  const fields: [keyof typeof input, string][] = [
    ["participants", "Peserta"],
    ["summary", "Ringkasan"],
    ["decisions", "Keputusan / output diskusi"],
  ];
  for (const [k, label] of fields) {
    const v = input[k].trim();
    if (!v) return { ok: false, error: `${label} wajib diisi.`, field: k };
    if (v.length > LIMITS.longText) return { ok: false, error: `${label} maksimal ${LIMITS.longText} karakter.`, field: k };
  }
  const at = now.toISOString();
  return {
    ok: true,
    value: edit(db, id, (np) => {
      const n = np.notulensi.length + 1;
      np.notulensi.push({
        id: `${np.id}-n${n}-${now.getTime()}`,
        date: input.date,
        participants: input.participants.trim(),
        summary: input.summary.trim(),
        decisions: input.decisions.trim(),
        byId: actor.memberId,
        at,
      });
    }),
  };
}

export function updatePhase(
  db: Db,
  actor: Actor,
  id: string,
  phaseId: string,
  title: string,
  targetDate: string,
  _now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") {
    return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  }

  const cleanTitle = title.trim();
  if (!cleanTitle) return { ok: false, error: "Judul phase wajib diisi.", field: "title" };
  if (!isValidDate(targetDate)) return { ok: false, error: "Tanggal target tidak valid.", field: "targetDate" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const ph = np.phases.find((x) => x.id === phaseId);
  if (!ph) return { ok: false, error: "Phase tidak ditemukan." };

  ph.title = cleanTitle;
  ph.targetDate = targetDate;

  return { ok: true, value: next };
}

export function addPhase(
  db: Db,
  actor: Actor,
  id: string,
  title: string,
  targetDate: string,
  _now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") {
    return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  }

  const cleanTitle = title.trim();
  if (!cleanTitle) return { ok: false, error: "Judul phase wajib diisi.", field: "title" };
  if (!isValidDate(targetDate)) return { ok: false, error: "Tanggal target tidak valid.", field: "targetDate" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const nextIdx = np.phases.length + 1;
  const phId = `${np.id}-ph${nextIdx}`;

  np.phases.push({
    id: phId,
    title: cleanTitle,
    targetDate,
    deliverables: [],
  });

  return { ok: true, value: next };
}

export function removePhase(db: Db, actor: Actor, id: string, phaseId: string, _now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") {
    return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  }

  if (p.phases.length <= 1) return { ok: false, error: "Minimal satu phase." };

  const ph = p.phases.find((x) => x.id === phaseId);
  if (!ph) return { ok: false, error: "Phase tidak ditemukan." };
  if (ph.deliverables.some((d) => d.done)) {
    return { ok: false, error: "Phase yang sudah punya hasil terpenuhi tidak bisa dihapus." };
  }

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  np.phases = np.phases.filter((x) => x.id !== phaseId);

  return { ok: true, value: next };
}

export function addDeliverable(
  db: Db,
  actor: Actor,
  id: string,
  phaseId: string,
  title: string,
  _now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") {
    return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  }

  const cleanTitle = title.trim();
  if (!cleanTitle) return { ok: false, error: "Judul hasil wajib diisi.", field: "title" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const ph = np.phases.find((x) => x.id === phaseId);
  if (!ph) return { ok: false, error: "Phase tidak ditemukan." };

  const dId = `${ph.id}-d${ph.deliverables.length + 1}`;
  ph.deliverables.push({
    id: dId,
    title: cleanTitle,
    done: false,
    note: "",
    doneAt: null,
    doneBy: null,
  });

  return { ok: true, value: next };
}

export function removeDeliverable(
  db: Db,
  actor: Actor,
  id: string,
  phaseId: string,
  delivId: string,
  _now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "perencanaan" && p.stage !== "pengerjaan") {
    return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  }

  const ph = p.phases.find((x) => x.id === phaseId);
  if (!ph) return { ok: false, error: "Phase tidak ditemukan." };
  const d = ph.deliverables.find((x) => x.id === delivId);
  if (!d) return { ok: false, error: "Hasil tidak ditemukan." };
  if (d.done) return { ok: false, error: "Batalkan tanda dulu sebelum menghapus." };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const targetPh = np.phases.find((x) => x.id === phaseId)!;
  targetPh.deliverables = targetPh.deliverables.filter((x) => x.id !== delivId);

  return { ok: true, value: next };
}

export function markDeliverable(
  db: Db,
  actor: Actor,
  id: string,
  phaseId: string,
  delivId: string,
  note: string,
  now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm", "anggota"])) {
    return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  }
  if (p.stage !== "pengerjaan") return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };

  const states = phaseStates(p);
  const phIdx = p.phases.findIndex((x) => x.id === phaseId);
  if (phIdx < 0) return { ok: false, error: "Phase tidak ditemukan." };
  if (states[phIdx] === "terkunci") {
    return { ok: false, error: "Phase ini masih terkunci. Penuhi dulu semua hasil wajib phase sebelumnya." };
  }

  const cleanNote = note.trim();
  if (!cleanNote) return { ok: false, error: "Catatan hasil wajib diisi.", field: "note" };
  if (cleanNote.length > LIMITS.note) return { ok: false, error: `Catatan maksimal ${LIMITS.note} karakter.`, field: "note" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const ph = np.phases.find((x) => x.id === phaseId)!;
  const d = ph.deliverables.find((x) => x.id === delivId);
  if (!d) return { ok: false, error: "Hasil tidak ditemukan." };

  const atIso = now.toISOString();
  d.done = true;
  d.note = cleanNote;
  d.doneAt = atIso;
  d.doneBy = actor.memberId;


  return { ok: true, value: next };
}

export function unmarkDeliverable(
  db: Db,
  actor: Actor,
  id: string,
  phaseId: string,
  delivId: string,
  _now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "pengerjaan") return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };

  const phIdx = p.phases.findIndex((x) => x.id === phaseId);
  if (phIdx < 0) return { ok: false, error: "Phase tidak ditemukan." };

  // check if any LATER phase has a done deliverable
  for (let i = phIdx + 1; i < p.phases.length; i++) {
    const laterPh = p.phases[i];
    if (laterPh && laterPh.deliverables.some((d) => d.done)) {
      return { ok: false, error: "Batalkan dulu hasil di phase berikutnya." };
    }
  }

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const ph = np.phases.find((x) => x.id === phaseId)!;
  const d = ph.deliverables.find((x) => x.id === delivId);
  if (!d) return { ok: false, error: "Hasil tidak ditemukan." };

  d.done = false;
  d.doneAt = null;
  d.doneBy = null;

  return { ok: true, value: next };
}

export function addUpdate(db: Db, actor: Actor, id: string, body: string, now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!["perencanaan", "pengerjaan"].includes(p.stage)) {
    return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  }

  const cleanBody = body.trim();
  if (!cleanBody) return { ok: false, error: "Isi update wajib diisi.", field: "body" };
  if (cleanBody.length > LIMITS.update) return { ok: false, error: `Update maksimal ${LIMITS.update} karakter.`, field: "body" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const atIso = now.toISOString();
  const uId = `${np.id}-u${np.updates.length + 1}-${Date.now()}`;

  np.updates.unshift({
    id: uId,
    authorId: actor.memberId,
    body: cleanBody,
    at: atIso,
  });

  return { ok: true, value: next };
}

export function addWeekly(
  db: Db,
  actor: Actor,
  id: string,
  weekStart: string,
  summary: string,
  rag: Rag,
  now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "pengerjaan") {
    return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  }

  if (!isMonday(weekStart)) return { ok: false, error: "Pilih hari Senin.", field: "weekStart" };
  if (p.weekly.some((w) => w.weekStart === weekStart)) {
    return { ok: false, error: "Ringkasan minggu ini sudah ada.", field: "weekStart" };
  }
  const cleanSummary = summary.trim();
  if (!cleanSummary) return { ok: false, error: "Ringkasan wajib diisi.", field: "summary" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const atIso = now.toISOString();
  const wId = `${np.id}-w-${weekStart}`;

  np.weekly.unshift({
    id: wId,
    weekStart,
    summary: cleanSummary,
    rag,
    authorId: actor.memberId,
    at: atIso,
  });
  np.rag = rag;

  return { ok: true, value: next };
}

export function setRag(db: Db, actor: Actor, id: string, rag: Rag, _now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "pengerjaan") return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  np.rag = rag;
  return { ok: true, value: next };
}

export function setPrdStatus(db: Db, actor: Actor, id: string, status: PrdStatus, _now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["bd", "pm", "atasan"])) {
    return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  }
  if (PRD_STATUS_MODE !== "manual") {
    return { ok: false, error: "Status PRD dihitung otomatis." };
  }

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  np.prdStatus = status;
  return { ok: true, value: next };
}

export function addEscalation(db: Db, actor: Actor, id: string, question: string, now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "pengerjaan") return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };

  const cleanQ = question.trim();
  if (!cleanQ) return { ok: false, error: "Pertanyaan wajib diisi.", field: "question" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const atIso = now.toISOString();
  const escId = `${np.id}-esc-${Date.now()}`;

  np.escalations.unshift({
    id: escId,
    question: cleanQ,
    askedById: actor.memberId,
    at: atIso,
    status: "terbuka",
    answer: "",
    answeredById: null,
  });

  return { ok: true, value: next };
}

export function answerEscalation(
  db: Db,
  actor: Actor,
  id: string,
  escId: string,
  answer: string,
  _now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["atasan"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };

  const esc = p.escalations.find((e) => e.id === escId);
  if (!esc) return { ok: false, error: "Eskalasi tidak ditemukan." };
  if (esc.status !== "terbuka") return { ok: false, error: "Eskalasi ini sudah dijawab." };

  const cleanAns = answer.trim();
  if (!cleanAns) return { ok: false, error: "Jawaban wajib diisi.", field: "answer" };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const targetEsc = np.escalations.find((e) => e.id === escId)!;

  targetEsc.status = "dijawab";
  targetEsc.answer = cleanAns;
  targetEsc.answeredById = actingMember(db, actor, "atasan", np.atasanId);

  return { ok: true, value: next };
}

export function addScopeChange(
  db: Db,
  actor: Actor,
  id: string,
  description: string,
  costImpact: string,
  now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["pm"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "pengerjaan") return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };

  const cleanDesc = description.trim();
  if (!cleanDesc) return { ok: false, error: "Deskripsi wajib diisi.", field: "description" };

  let rpVal = 0;
  const cleanCost = costImpact.trim();
  if (cleanCost !== "") {
    const isNeg = cleanCost.startsWith("-");
    const digitsOnly = cleanCost.replace(/^-/, "").replace(/\./g, "").trim();
    if (!/^\d+$/.test(digitsOnly)) {
      return { ok: false, error: "Dampak biaya hanya angka rupiah, boleh diawali minus.", field: "costImpact" };
    }
    rpVal = Number(digitsOnly) * (isNeg ? -1 : 1);
  }

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const atIso = now.toISOString();
  const scId = `${np.id}-sc-${Date.now()}`;

  np.scopeChanges.unshift({
    id: scId,
    description: cleanDesc,
    costImpactRp: rpVal,
    status: "diajukan",
    requestedById: actor.memberId,
    decidedById: null,
    at: atIso,
  });

  return { ok: true, value: next };
}

export function decideScopeChange(
  db: Db,
  actor: Actor,
  id: string,
  scId: string,
  approve: boolean,
  _now: Date
): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["atasan"])) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };

  const sc = p.scopeChanges.find((s) => s.id === scId);
  if (!sc) return { ok: false, error: "Perubahan scope tidak ditemukan." };
  if (sc.status !== "diajukan") return { ok: false, error: "Perubahan ini sudah diputuskan." };

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const targetSc = np.scopeChanges.find((s) => s.id === scId)!;

  targetSc.status = approve ? "disetujui" : "ditolak";
  targetSc.decidedById = actingMember(db, actor, "atasan", np.atasanId);

  return { ok: true, value: next };
}

export function closeProject(db: Db, actor: Actor, id: string, checklist: Closing["checklist"], notes: string, now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, CLOSING_ROLES)) return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  if (p.stage !== "pengerjaan") return { ok: false, error: `Langkah ini tidak berlaku di tahap ${STAGE_LABELS[p.stage]}.` };
  if (CLOSING_REQUIRES_ALL_PHASES && !allPhasesComplete(p)) {
    return { ok: false, error: "Masih ada hasil wajib yang belum terpenuhi." };
  }
  if (CLOSING_CHECKLIST) {
    if (!checklist.serahTerima || !checklist.ujiAkhir || !checklist.targetVsAktual || !checklist.pelajaran) {
      return { ok: false, error: "Lengkapi checklist penutupan dulu.", field: "checklist" };
    }
    if (!notes.trim()) return { ok: false, error: "Catatan penutupan wajib diisi.", field: "notes" };
    if (notes.length > LIMITS.longText) return { ok: false, error: "Catatan penutupan terlalu panjang.", field: "notes" };
  }

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  const atIso = now.toISOString();
  np.closing = { checklist: { ...checklist }, notes: notes.trim(), closedById: actor.memberId, closedAt: atIso };
  np.stage = "selesai";
  np.prdStatus = "selesai";
  np.transitions.push({ from: "pengerjaan", to: "selesai", at: atIso, byId: actor.memberId, note: "Proyek ditutup" });
  return { ok: true, value: next };
}

export function setArchived(db: Db, actor: Actor, id: string, archived: boolean, _now: Date): Result<Db> {
  const p = checkProjectExists(db, id);
  if (!p) return { ok: false, error: "Proyek tidak ditemukan." };
  if (!can(actor, ["bd", "pm", "atasan"])) {
    return { ok: false, error: "Peranmu tidak bisa melakukan ini." };
  }

  if (archived && ARCHIVE_ONLY_TERMINAL && p.stage !== "selesai" && p.stage !== "tidak_dilanjutkan") {
    return { ok: false, error: "Hanya proyek selesai atau tidak dilanjutkan yang bisa diarsipkan." };
  }

  const next = structuredClone(db);
  const np = next.projects.find((proj) => proj.id === id)!;
  np.archived = archived;
  return { ok: true, value: next };
}

export function filterProjects(
  db: Db,
  f: {
    q: string;
    category: string;
    prdStatus: PrdStatus | "";
    gate: GateFilter;
    archived: boolean;
    /** When set, filter by dashboard pipeline stage and include archived matches (Penutupan). */
    pipeline?: PipelineStage | "";
  }
): Project[] {
  const qClean = f.q.trim().toLowerCase();
  return db.projects
    .filter((p) => {
      if (f.pipeline) {
        if (pipelineStageOf(p) !== f.pipeline) return false;
      } else if (p.archived !== f.archived) {
        return false;
      }
      if (f.category && p.category !== f.category) return false;
      if (f.prdStatus && p.prdStatus !== f.prdStatus) return false;
      if (!f.pipeline && !stageMatchesGate(p.stage, f.gate)) return false;

      if (qClean) {
        const picName = memberName(db, p.picId).toLowerCase();
        const matchTitle = p.title.toLowerCase().includes(qClean);
        const matchPic = picName.includes(qClean);
        if (!matchTitle && !matchPic) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function dashboardStats(db: Db, now: Date) {
  const activeProjects = db.projects.filter((p) => !p.archived);
  const activeCount = activeProjects.filter((p) => p.stage !== "selesai" && p.stage !== "tidak_dilanjutkan").length;
  const doneCount = activeProjects.filter((p) => p.stage === "selesai").length;
  const lateCount = activeProjects.filter((p) => isLate(p, now)).length;

  const progProjects = activeProjects.filter((p) => p.stage === "pengerjaan");
  const totalProg = progProjects.reduce((acc, p) => acc + progressPct(p), 0);
  const avgProgress = progProjects.length > 0 ? Math.round(totalProg / progProjects.length) : 0;

  const byPrdStatus = PRD_STATUS_ORDER.map((status) => ({
    status,
    count: activeProjects.filter((p) => p.prdStatus === status).length,
  }));

  const byCategory = CATEGORIES.map((cat) => {
    const catProjects = activeProjects.filter((p) => p.category === cat);
    const validProg = catProjects.filter((p) => ["perencanaan", "pengerjaan", "selesai"].includes(p.stage));
    const sumProg = validProg.reduce((acc, p) => acc + progressPct(p), 0);
    const catAvg = validProg.length > 0 ? Math.round(sumProg / validProg.length) : 0;
    return {
      category: cat,
      count: catProjects.length,
      avgProgress: catAvg,
    };
  });

  const runningStages: Stage[] = ["perencanaan", "pengerjaan"];
  const runningRaw = activeProjects
    .filter((p) => runningStages.includes(p.stage))
    .map((p) => {
      const ap = activePhase(p);
      const phaseTitle = ap ? ap.title : p.stage === "pengerjaan" ? "Siap ditutup" : "Perencanaan";
      return {
        project: p,
        phaseTitle,
        daysLeft: daysLeft(p, now),
        progress: progressPct(p),
        late: isLate(p, now),
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const allUpdates = activeProjects.flatMap((p) => p.updates.map((u) => ({ project: p, update: u })));
  allUpdates.sort((a, b) => b.update.at.localeCompare(a.update.at));

  return {
    active: activeCount,
    done: doneCount,
    late: lateCount,
    avgProgress,
    byPrdStatus,
    byCategory,
    running: runningRaw,
    timeline: allUpdates,
  };
}

export interface ActivityRow {
  at: string;
  projectId: string;
  projectTitle: string;
  kind: "update" | "hasil" | "tahap" | "mingguan";
  detail: string;
  byId: string;
}

export function reportFor(db: Db, from: string, to: string) {
  const rows: ActivityRow[] = [];
  const projMap = new Map<string, { updates: number; deliverablesDone: number; transitions: number; active: boolean }>();

  for (const p of db.projects) {
    if (!projMap.has(p.id)) {
      projMap.set(p.id, { updates: 0, deliverablesDone: 0, transitions: 0, active: p.stage !== "selesai" && p.stage !== "tidak_dilanjutkan" });
    }

    // Updates
    for (const u of p.updates) {
      const uDate = todayStr(new Date(u.at));
      if (uDate >= from && uDate <= to) {
        rows.push({
          at: u.at,
          projectId: p.id,
          projectTitle: p.title,
          kind: "update",
          detail: u.body,
          byId: u.authorId,
        });
        const stats = projMap.get(p.id)!;
        stats.updates++;
      }
    }

    // Deliverables done
    for (const ph of p.phases) {
      for (const d of ph.deliverables) {
        if (d.done && d.doneAt) {
          const dDate = todayStr(new Date(d.doneAt));
          if (dDate >= from && dDate <= to) {
            rows.push({
              at: d.doneAt,
              projectId: p.id,
              projectTitle: p.title,
              kind: "hasil",
              detail: `Hasil wajib terpenuhi: ${d.title}`,
              byId: d.doneBy || p.picId,
            });
            const stats = projMap.get(p.id)!;
            stats.deliverablesDone++;
          }
        }
      }
    }

    // Transitions
    for (const t of p.transitions) {
      const tDate = todayStr(new Date(t.at));
      if (tDate >= from && tDate <= to) {
        const fromLbl = t.from ? STAGE_LABELS[t.from] : "Baru";
        const toLbl = STAGE_LABELS[t.to];
        const detail = t.note ? `Tahap: ${fromLbl} → ${toLbl} · ${t.note}` : `Tahap: ${fromLbl} → ${toLbl}`;
        rows.push({
          at: t.at,
          projectId: p.id,
          projectTitle: p.title,
          kind: "tahap",
          detail,
          byId: t.byId,
        });
        const stats = projMap.get(p.id)!;
        stats.transitions++;
      }
    }

    // Weekly
    for (const w of p.weekly) {
      const wDate = todayStr(new Date(w.at));
      if (wDate >= from && wDate <= to) {
        rows.push({
          at: w.at,
          projectId: p.id,
          projectTitle: p.title,
          kind: "mingguan",
          detail: `Ringkasan mingguan: ${w.summary}`,
          byId: w.authorId,
        });
      }
    }
  }

  rows.sort((a, b) => b.at.localeCompare(a.at));

  const projectsSummary = db.projects
    .map((p) => {
      const st = projMap.get(p.id)!;
      return {
        project: p,
        updates: st.updates,
        deliverablesDone: st.deliverablesDone,
        transitions: st.transitions,
      };
    })
    .filter((x) => x.updates > 0 || x.deliverablesDone > 0 || x.transitions > 0 || x.project.stage !== "selesai" && x.project.stage !== "tidak_dilanjutkan");

  const endDateObj = new Date(to + "T12:00:00");
  let activeProjects = 0;
  let finished = 0;
  let stopped = 0;
  let late = 0;

  for (const p of db.projects) {
    if (p.stage !== "selesai" && p.stage !== "tidak_dilanjutkan") {
      activeProjects++;
    }
    if (isLate(p, endDateObj)) {
      late++;
    }
    for (const t of p.transitions) {
      const tDate = todayStr(new Date(t.at));
      if (tDate >= from && tDate <= to) {
        if (t.to === "selesai") finished++;
        if (t.to === "tidak_dilanjutkan") stopped++;
      }
    }
  }

  const totalUpdates = rows.filter((r) => r.kind === "update").length;
  const totalDeliv = rows.filter((r) => r.kind === "hasil").length;

  return {
    rows,
    projects: projectsSummary,
    summary: {
      activeProjects,
      finished,
      stopped,
      late,
      updates: totalUpdates,
      deliverablesDone: totalDeliv,
    },
  };
}

export function toCsv(header: string[], rows: (string | number)[][]): string {
  const escapeCell = (cell: string | number) => {
    const s = String(cell);
    if (s.includes(",") || s.includes('"') || s.includes("\r") || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [header.map(escapeCell).join(",")];
  for (const r of rows) {
    lines.push(r.map(escapeCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export function projectReportCsv(db: Db, report: ReturnType<typeof reportFor>, endDate: Date): string {
  const header = [
    "Proyek",
    "Kategori",
    "PIC",
    "Tahap",
    "Status PRD",
    "Progress %",
    "Target",
    "Terlambat",
    "Update",
    "Hasil wajib terpenuhi",
    "Perpindahan tahap",
  ];
  const rows = report.projects.map((item) => {
    const p = item.project;
    const pic = memberName(db, p.picId);
    const stageLbl = STAGE_LABELS[p.stage];
    const prdLbl = PRD_STATUS_LABELS[p.prdStatus];
    const prog = progressPct(p);
    const lateStr = isLate(p, endDate) ? "Ya" : "Tidak";
    return [p.title, p.category, pic, stageLbl, prdLbl, prog, p.targetDate, lateStr, item.updates, item.deliverablesDone, item.transitions];
  });
  return toCsv(header, rows);
}

export function activityCsv(db: Db, report: ReturnType<typeof reportFor>): string {
  const header = ["Waktu", "Proyek", "Jenis", "Rincian", "Oleh"];
  const kindMap: Record<ActivityRow["kind"], string> = {
    update: "Update harian",
    hasil: "Hasil wajib",
    tahap: "Tahap",
    mingguan: "Ringkasan mingguan",
  };

  const rows = report.rows.map((r) => {
    const dateObj = new Date(r.at);
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    const hh = String(dateObj.getHours()).padStart(2, "0");
    const mm = String(dateObj.getMinutes()).padStart(2, "0");
    const waktu = `${y}-${m}-${d} ${hh}:${mm}`;
    const jenis = kindMap[r.kind];
    const oleh = memberName(db, r.byId);
    return [waktu, r.projectTitle, jenis, r.detail, oleh];
  });

  return toCsv(header, rows);
}
