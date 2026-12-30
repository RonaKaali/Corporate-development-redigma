import { STAGES } from "./types";
import { normalizeWorkplan } from "./workplan";
import type {
  BacklogInput,
  ClosingInput,
  CostEntryInput,
  CreateIdeaInput,
  Decision,
  EscalationDecisionInput,
  EscalationInput,
  InterviewInput,
  NotulenInput,
  ProgramDocInput,
  RagOverrideInput,
  RiskInput,
  ScopeChangeInput,
  ScopeDecisionInput,
  ScqaInput,
  SprintInput,
  Stage,
  TaskInput,
  TransitionInput,
  UpdateIdeaInput,
  WeeklyReportInput,
  FollowUpInput,
  FollowUpPatch,
} from "./types";

export interface InputIssue {
  path: string;
  message: string;
}

export class BdpmInputError extends Error {
  readonly issues: InputIssue[];
  constructor(issues: InputIssue[]) {
    super("invalid input");
    this.name = "BdpmInputError";
    this.issues = issues;
  }
}

type Obj = Record<string, unknown>;
type Check = (value: unknown, path: string, issues: InputIssue[]) => unknown;

interface Field {
  check: Check;
  required?: boolean;
  fallback?: unknown;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHORT = 200;
const MEDIUM = 2000;
const LONG = 10000;
const DECISIONS: readonly Decision[] = ["go", "no_go", "escalate", "return", "close"];

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(max: number, nonEmpty: boolean): Check {
  return (value, path, issues) => {
    if (typeof value !== "string") {
      issues.push({ path, message: "harus teks" });
      return undefined;
    }
    const trimmed = value.trim();
    if (nonEmpty && trimmed === "") issues.push({ path, message: "wajib diisi" });
    else if (trimmed.length > max) issues.push({ path, message: "terlalu panjang" });
    return trimmed;
  };
}

/** Waktu dari database dikirim balik apa adanya (ketelitian mikrodetik dipertahankan). */
const timestamp: Check = (value, path, issues) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) {
    issues.push({ path, message: "format waktu salah" });
    return undefined;
  }
  return value;
};

const uuid: Check = (value, path, issues) => {
  if (typeof value !== "string" || !UUID.test(value)) {
    issues.push({ path, message: "format uuid salah" });
    return undefined;
  }
  return value.toLowerCase();
};

export function isRealDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const date: Check = (value, path, issues) => {
  if (typeof value !== "string" || !isRealDate(value)) {
    issues.push({ path, message: "format tanggal YYYY-MM-DD" });
    return undefined;
  }
  return value;
};

const monday: Check = (value, path, issues) => {
  const parsed = date(value, path, issues);
  if (typeof parsed === "string" && new Date(`${parsed}T00:00:00Z`).getUTCDay() !== 1) {
    issues.push({ path, message: "harus hari Senin" });
  }
  return parsed;
};

const rupiah: Check = (value, path, issues) => {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    issues.push({ path, message: "harus bilangan bulat >= 0" });
    return undefined;
  }
  return value;
};

const integer: Check = (value, path, issues) => {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    issues.push({ path, message: "harus bilangan bulat" });
    return undefined;
  }
  return value;
};

const bool: Check = (value, path, issues) => {
  if (typeof value !== "boolean") {
    issues.push({ path, message: "harus boolean" });
    return undefined;
  }
  return value;
};

function oneOf(options: readonly string[]): Check {
  return (value, path, issues) => {
    if (typeof value !== "string" || !options.includes(value)) {
      issues.push({ path, message: "pilihan tidak dikenal" });
      return undefined;
    }
    return value;
  };
}

function nullable(check: Check): Check {
  return (value, path, issues) => (value === null ? null : check(value, path, issues));
}

function req(check: Check): Field {
  return { check, required: true };
}

function opt(check: Check, fallback?: unknown): Field {
  return fallback === undefined ? { check } : { check, fallback };
}

function readFields(
  body: Obj,
  fields: Record<string, Field>,
  issues: InputIssue[],
  prefix: string,
  partial: boolean,
): Obj {
  const out: Obj = {};
  for (const [key, field] of Object.entries(fields)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const value = body[key];
    if (value === undefined) {
      if (partial) continue;
      if (field.required) issues.push({ path, message: "wajib diisi" });
      else if (field.fallback !== undefined) out[key] = field.fallback;
      continue;
    }
    out[key] = field.check(value, path, issues);
  }
  return out;
}

function run<T>(body: unknown, fields: Record<string, Field>, partial: boolean, extra?: (out: Obj, issues: InputIssue[]) => void): T {
  const issues: InputIssue[] = [];
  if (!isObj(body)) throw new BdpmInputError([{ path: "", message: "body harus objek" }]);
  const out = readFields(body, fields, issues, "", partial);
  if (partial && Object.keys(out).length === 0) issues.push({ path: "", message: "tidak ada perubahan" });
  extra?.(out, issues);
  if (issues.length > 0) throw new BdpmInputError(issues);
  return out as T;
}

const PROJECT_KINDS = ["produk_jualan", "alat_internal", "sistem", "sop"] as const;
const PRIORITIES = ["tinggi", "sedang", "rendah"] as const;
/** Batas ukuran rencana kerja (JSON) supaya satu baris ide tidak membengkak. */
export const MAX_WORKPLAN_BYTES = 200_000;

const percent: Check = (value, path, issues) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
    issues.push({ path, message: "harus angka 0-100" });
    return undefined;
  }
  return Math.round(value);
};

const textList: Check = (value, path, issues) => {
  if (!Array.isArray(value) || value.length > 30 || value.some((v) => typeof v !== "string" || v.trim().length > SHORT)) {
    issues.push({ path, message: "harus daftar teks (maks 30)" });
    return undefined;
  }
  return [...new Set(value.map((v: string) => v.trim()).filter(Boolean))];
};

/** Rencana kerja dirapikan dengan normalizeWorkplan (bentuk tetap) lalu dicek ukurannya. */
const workplan: Check = (value, path, issues) => {
  if (value === null) return null;
  if (!isObj(value)) {
    issues.push({ path, message: "harus objek" });
    return undefined;
  }
  const clean = normalizeWorkplan(value);
  if (JSON.stringify(clean).length > MAX_WORKPLAN_BYTES) {
    issues.push({ path, message: "rencana kerja terlalu besar" });
    return undefined;
  }
  return clean;
};

/** Field objective proyek (transkrip Corporate Development) — sama untuk buat & ubah ide. */
const objectiveFields: Record<string, Field> = {
  projectKind: opt(nullable(oneOf(PROJECT_KINDS))),
  startsOn: opt(nullable(date)),
  targetOn: opt(nullable(date)),
  involvedDivisions: opt(textList),
  recipientUser: opt(nullable(text(SHORT, false))),
  priority: opt(nullable(oneOf(PRIORITIES))),
  onHold: opt(bool),
  progressPct: opt(nullable(percent)),
  picName: opt(nullable(text(SHORT, false))),
  workplan: opt(workplan),
};

export function parseCreateIdea(body: unknown): CreateIdeaInput {
  return run<CreateIdeaInput>(
    body,
    { title: req(text(SHORT, true)), summary: opt(text(LONG, false), ""), atasanId: opt(uuid), ...objectiveFields },
    false,
    (out, issues) => {
      const proposer = isObj(body) ? body.proposer : undefined;
      if (!isObj(proposer)) {
        issues.push({ path: "proposer", message: "wajib diisi" });
        return;
      }
      out.proposer =
        proposer.id !== undefined
          ? readFields(proposer, { id: req(uuid) }, issues, "proposer", false)
          : readFields(
              proposer,
              {
                name: req(text(SHORT, true)),
                contact: req(text(SHORT, true)),
                organization: opt(text(SHORT, false)),
                notes: opt(text(LONG, false)),
              },
              issues,
              "proposer",
              false,
            );
    },
  );
}

export function parseUpdateIdea(body: unknown): UpdateIdeaInput {
  return run<UpdateIdeaInput>(
    body,
    {
      title: opt(text(SHORT, true)),
      summary: opt(text(LONG, false)),
      pmId: opt(nullable(uuid)),
      atasanId: opt(uuid),
      expectedUpdatedAt: opt(timestamp),
      ...objectiveFields,
    },
    true,
    (out, issues) => {
      if (Object.keys(out).length === 1 && "expectedUpdatedAt" in out) issues.push({ path: "", message: "tidak ada perubahan" });
    },
  );
}

export function parseTransition(body: unknown): TransitionInput {
  const stages: readonly Stage[] = STAGES;
  return run<TransitionInput>(
    body,
    {
      decision: req(oneOf(DECISIONS)),
      toStage: req(oneOf(stages)),
      expectedFromStage: req(oneOf(stages)),
      reason: opt(text(MEDIUM, false)),
      resubmitCondition: opt(text(MEDIUM, false)),
    },
    false,
  );
}

const interviewFields: Record<string, Field> = {
  heldOn: req(date),
  notes: req(text(LONG, false)),
  interviewerId: opt(uuid),
};

export function parseInterview(body: unknown): InterviewInput {
  return run<InterviewInput>(body, interviewFields, false);
}

export function parseInterviewPatch(body: unknown): Partial<InterviewInput> {
  return run<Partial<InterviewInput>>(body, interviewFields, true);
}

export function parseScqa(body: unknown): ScqaInput {
  const t = opt(text(LONG, false));
  return run<ScqaInput>(body, { situation: t, complication: t, question: t, answer: t }, true);
}

export function parseProgramDoc(body: unknown): ProgramDocInput {
  const t = opt(text(LONG, false));
  return run<ProgramDocInput>(
    body,
    {
      problem: t,
      goal: t,
      targetMetrics: t,
      scopeIn: t,
      scopeOut: t,
      benefitEstimate: t,
      bigPlanFlow: t,
      bigPlanMilestones: t,
      costEstimateRp: opt(nullable(rupiah)),
      bigPlanBudgetRp: opt(nullable(rupiah)),
    },
    true,
  );
}

const sprintFields: Record<string, Field> = {
  name: req(text(SHORT, true)),
  startsOn: req(date),
  endsOn: req(date),
  goal: opt(text(MEDIUM, false), ""),
};

function sprintRange(out: Obj, issues: InputIssue[]): void {
  const { startsOn, endsOn } = out;
  if (typeof startsOn === "string" && typeof endsOn === "string" && endsOn < startsOn) {
    issues.push({ path: "endsOn", message: "harus >= tanggal mulai" });
  }
}

export function parseSprint(body: unknown): SprintInput {
  return run<SprintInput>(body, sprintFields, false, sprintRange);
}

export function parseSprintPatch(body: unknown): Partial<SprintInput> {
  return run<Partial<SprintInput>>(body, sprintFields, true, sprintRange);
}

const backlogFields: Record<string, Field> = {
  title: req(text(SHORT, true)),
  description: opt(text(LONG, false)),
  sprintId: opt(nullable(uuid)),
  position: opt(rupiah, 0),
  status: opt(oneOf(["backlog", "sprint", "selesai"]), "backlog"),
};

export function parseBacklog(body: unknown): BacklogInput {
  return run<BacklogInput>(body, backlogFields, false);
}

export function parseBacklogPatch(body: unknown): Partial<BacklogInput> {
  return run<Partial<BacklogInput>>(body, backlogFields, true);
}

const taskFields: Record<string, Field> = {
  title: req(text(SHORT, true)),
  backlogItemId: opt(nullable(uuid)),
  picUserId: opt(nullable(uuid)),
  dueOn: opt(nullable(date)),
  status: opt(oneOf(["belum", "jalan", "selesai"]), "belum"),
};

export function parseTask(body: unknown): TaskInput {
  return run<TaskInput>(body, taskFields, false);
}

export function parseTaskPatch(body: unknown): Partial<TaskInput> {
  return run<Partial<TaskInput>>(body, taskFields, true);
}

const riskFields: Record<string, Field> = {
  description: req(text(MEDIUM, true)),
  impact: req(oneOf(["rendah", "sedang", "tinggi"])),
  mitigation: opt(text(MEDIUM, false), ""),
  status: opt(oneOf(["terbuka", "baru", "tertutup"]), "baru"),
};

export function parseRisk(body: unknown): RiskInput {
  return run<RiskInput>(body, riskFields, false);
}

export function parseRiskPatch(body: unknown): Partial<RiskInput> {
  return run<Partial<RiskInput>>(body, riskFields, true);
}

const weeklyFields: Record<string, Field> = {
  weekStart: req(monday),
  done: req(text(LONG, true)),
  next: req(text(LONG, true)),
  blockers: opt(text(LONG, false), ""),
  demoable: opt(text(LONG, false), ""),
};

export function parseWeeklyReport(body: unknown): WeeklyReportInput {
  return run<WeeklyReportInput>(body, weeklyFields, false);
}

export function parseWeeklyReportPatch(body: unknown): Partial<WeeklyReportInput> {
  return run<Partial<WeeklyReportInput>>(body, weeklyFields, true);
}

export function parseCostEntry(body: unknown): CostEntryInput {
  return run<CostEntryInput>(
    body,
    {
      kind: req(oneOf(["rencana", "realisasi"])),
      amountRp: req(rupiah),
      period: req(date),
      note: opt(text(MEDIUM, false)),
    },
    false,
  );
}

export function parseRagOverride(body: unknown): RagOverrideInput {
  return run<RagOverrideInput>(
    body,
    { color: req(nullable(oneOf(["hijau", "kuning", "merah"]))), reason: opt(text(MEDIUM, false), "") },
    false,
    (out, issues) => {
      if (out.color !== null && out.color !== undefined && out.reason === "") {
        issues.push({ path: "reason", message: "wajib diisi" });
      }
    },
  );
}

export function parseScopeChange(body: unknown): ScopeChangeInput {
  return run<ScopeChangeInput>(
    body,
    {
      proposal: req(text(MEDIUM, true)),
      reason: req(text(MEDIUM, true)),
      scheduleImpactDays: opt(integer, 0),
      costImpactRp: opt(integer, 0),
    },
    false,
  );
}

export function parseScopeDecision(body: unknown): ScopeDecisionInput {
  return run<ScopeDecisionInput>(body, { approve: req(bool), note: opt(text(MEDIUM, false)) }, false);
}

export function parseEscalation(body: unknown): EscalationInput {
  return run<EscalationInput>(body, { question: req(text(MEDIUM, true)) }, false);
}

export function parseEscalationDecision(body: unknown): EscalationDecisionInput {
  return run<EscalationDecisionInput>(body, { decision: req(text(MEDIUM, true)) }, false);
}

export function parseClosing(body: unknown): ClosingInput {
  const t = opt(text(LONG, false));
  return run<ClosingInput>(
    body,
    {
      handoverNotes: t,
      finalTestResult: t,
      targetVsActual: t,
      lessons: t,
      mentoringPlan: t,
      mentoringPicId: opt(nullable(uuid)),
    },
    true,
  );
}

/** Sama dengan batas di tabel bdpm.follow_ups. */
export const FOLLOW_UP_MAX = 500;

/** Batas panjang satu notulen weekly (termasuk lampiran transkrip). */
export const MAX_NOTULEN_CHARS = 2_000_000;

export function parseNotulen(body: unknown): NotulenInput {
  return run<NotulenInput>(body, { meetingOn: req(date), markdown: req(text(MAX_NOTULEN_CHARS, true)) }, false);
}

const followUpFields: Record<string, Field> = {
  ideaId: opt(nullable(uuid)),
  meetingOn: req(date),
  title: req(text(FOLLOW_UP_MAX, true)),
  ownerId: req(uuid),
  dueOn: req(date),
};

export function parseFollowUp(body: unknown): FollowUpInput {
  return run<FollowUpInput>(body, followUpFields, false, (out, issues) => {
    if (typeof out.dueOn === "string" && typeof out.meetingOn === "string" && out.dueOn < out.meetingOn) {
      issues.push({ path: "dueOn", message: "tenggat tidak boleh sebelum tanggal rapat" });
    }
  });
}

export function parseFollowUpPatch(body: unknown): FollowUpPatch {
  const { title, ownerId, dueOn } = followUpFields;
  return run<FollowUpPatch>(body, { title, ownerId, dueOn, status: req(oneOf(["terbuka", "selesai", "batal"])) }, true);
}

export function parseStop(body: unknown): { reason: string } {
  return run<{ reason: string }>(body, { reason: req(text(MEDIUM, true)) }, false);
}

export function parseUuidParam(value: string, path: string): string {
  const issues: InputIssue[] = [];
  const parsed = uuid(value, path, issues);
  if (issues.length > 0 || typeof parsed !== "string") throw new BdpmInputError(issues);
  return parsed;
}
