import { columns, maybeRow, oneRow, pick, rows, rpcData, snake, toDbRow } from "./db";
import { normalizeWorkplan } from "./workplan";
import type { BdpmDb, Row } from "./db";
import { BOARD_STAGES } from "./guards";
import { BdpmDbError, BdpmHttpError, conflict, forbidden, invalid, notFound } from "./http";
import { computeRag } from "./rag";
import { allowedActions } from "./stage-machine";
import type {
  Actor,
  BacklogItem,
  BdpmConfig,
  BoardResponse,
  Closing,
  ClosingInput,
  ConfigCriteria,
  ConfigRag,
  CostEntry,
  CreateIdeaInput,
  Escalation,
  EscalationDecisionInput,
  IdeaDetail,
  IdeaStatus,
  IdeaSummary,
  Interview,
  InterviewInput,
  Member,
  MonitoringResponse,
  MonthlyCost,
  ProgramDoc,
  ProgramDocInput,
  ProjectKind,
  ProjectObjective,
  ProjectPriority,
  Proposer,
  RagOverrideInput,
  RagView,
  RejectionNotice,
  Risk,
  Role,
  ScopeChange,
  ScopeChangeInput,
  ScopeDecisionInput,
  Scqa,
  ScqaInput,
  Sprint,
  Stage,
  StageContext,
  StageTransition,
  Task,
  TransitionInput,
  UpdateIdeaInput,
  WeeklyReport,
  WorkplanHandover,
  FollowUp,
  FollowUpInput,
  FollowUpPatch,
  MyWorkResponse,
  NotulenFull,
  NotulenInput,
  NotulenItem,
} from "./types";

const MAX_IDEAS = 500;

const PROPOSER = ["id", "name", "contact", "organization", "notes"] as const;
const INTERVIEW = ["id", "heldOn", "interviewerId", "notes", "createdAt"] as const;
const SCQA = ["situation", "complication", "question", "answer", "updatedAt", "updatedBy"] as const;
const PROGRAM_DOC = [
  "problem",
  "goal",
  "targetMetrics",
  "scopeIn",
  "scopeOut",
  "costEstimateRp",
  "benefitEstimate",
  "bigPlanFlow",
  "bigPlanMilestones",
  "bigPlanBudgetRp",
  "updatedAt",
  "updatedBy",
] as const;
const TRANSITION = [
  "id",
  "ideaId",
  "fromStage",
  "toStage",
  "decision",
  "deciderId",
  "deciderRole",
  "reason",
  "criteriaSnapshot",
  "createdAt",
] as const;
const SCOPE_CHANGE = ["id", "proposal", "reason", "scheduleImpactDays", "costImpactRp", "status", "decisionNote"] as const;
const ESCALATION = ["id", "ideaId", "question", "requestedBy", "assigneeId", "status", "decision", "decidedAt", "createdAt"] as const;
const CLOSING = [
  "handoverNotes",
  "finalTestResult",
  "targetVsActual",
  "lessons",
  "mentoringPlan",
  "mentoringPicId",
  "preparedBy",
  "signedOffBy",
  "signedOffAt",
] as const;
const REJECTION = ["id", "ideaId", "recipientName", "recipientContact", "body", "channel", "createdAt"] as const;
const NOTULEN = ["id", "meetingOn", "createdBy", "createdAt"] as const;
const FOLLOW_UP = ["id", "ideaId", "meetingOn", "title", "ownerId", "dueOn", "status", "doneOn", "createdBy", "createdAt"] as const;
const IDEA_BASE = "id,title,summary,current_stage,status,bd_id,pm_id,atasan_id,created_at,updated_at";
/** Kolom objective & rencana kerja (migrasi 20261222120000_bdpm_objective_workplan.sql). */
export const OBJECTIVE_KEYS = [
  "projectKind",
  "startsOn",
  "targetOn",
  "involvedDivisions",
  "recipientUser",
  "priority",
  "onHold",
  "progressPct",
  "picName",
  "workplan",
] as const;
const IDEA_CORE = `${IDEA_BASE},${OBJECTIVE_KEYS.map(snake).join(",")}`;

export const CHILDREN = {
  sprints: { table: "sprints", keys: ["id", "name", "startsOn", "endsOn", "goal"], order: "starts_on" },
  backlog: { table: "backlog_items", keys: ["id", "title", "description", "sprintId", "position", "status"], order: "position" },
  tasks: { table: "tasks", keys: ["id", "title", "backlogItemId", "picUserId", "dueOn", "status"], order: "created_at" },
  risks: { table: "risks", keys: ["id", "description", "impact", "mitigation", "status"], order: "created_at" },
  weeklyReports: { table: "weekly_reports", keys: ["id", "weekStart", "done", "next", "blockers", "demoable"], order: "week_start" },
  costEntries: { table: "cost_entries", keys: ["id", "kind", "amountRp", "period", "note"], order: "period" },
} as const;

export const SELECTED_COLUMNS: Record<string, readonly string[]> = {
  proposers: PROPOSER,
  interviews: INTERVIEW,
  scqa: SCQA,
  program_docs: PROGRAM_DOC,
  stage_transitions: TRANSITION,
  scope_changes: SCOPE_CHANGE,
  escalations: ESCALATION,
  closings: CLOSING,
  rejection_notices: REJECTION,
  weekly_notulen: [...NOTULEN, "markdown"],
  follow_ups: FOLLOW_UP,
  ideas: IDEA_CORE.split(","),
  ...Object.fromEntries(Object.values(CHILDREN).map((spec) => [spec.table, spec.keys])),
};

export interface ChildTypes {
  sprints: Sprint;
  backlog: BacklogItem;
  tasks: Task;
  risks: Risk;
  weeklyReports: WeeklyReport;
  costEntries: CostEntry;
}

export type ChildKind = keyof ChildTypes;

function str(row: Row, key: string): string {
  const value = row[key];
  return typeof value === "string" ? value : "";
}

function ideaContext(row: Row): StageContext {
  return {
    id: str(row, "id"),
    currentStage: str(row, "current_stage") as Stage,
    status: str(row, "status") as IdeaStatus,
    bdId: str(row, "bd_id"),
    pmId: typeof row.pm_id === "string" ? row.pm_id : null,
    atasanId: str(row, "atasan_id"),
  };
}

function nested(row: Row, key: string): Row {
  const value = row[key];
  if (Array.isArray(value)) return (value[0] as Row | undefined) ?? {};
  return value && typeof value === "object" ? (value as Row) : {};
}

function dateOrNull(value: unknown): string | null {
  return typeof value === "string" && value ? value.slice(0, 10) : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

/** Field objective dari baris ide; kolom yang belum ada (migrasi belum jalan) jadi kosong. */
export function objectiveFrom(row: Row): ProjectObjective {
  const kinds: readonly ProjectKind[] = ["produk_jualan", "alat_internal", "sistem", "sop"];
  const priorities: readonly ProjectPriority[] = ["tinggi", "sedang", "rendah"];
  const progress = row.progress_pct;
  return {
    projectKind: kinds.includes(row.project_kind as ProjectKind) ? (row.project_kind as ProjectKind) : null,
    startsOn: dateOrNull(row.starts_on),
    targetOn: dateOrNull(row.target_on),
    involvedDivisions: Array.isArray(row.involved_divisions) ? row.involved_divisions.filter((d): d is string => typeof d === "string") : [],
    recipientUser: textOrNull(row.recipient_user),
    priority: priorities.includes(row.priority as ProjectPriority) ? (row.priority as ProjectPriority) : null,
    onHold: row.on_hold === true,
    progressPct: typeof progress === "number" && Number.isFinite(progress) ? progress : null,
    picName: textOrNull(row.pic_name),
    workplan: normalizeWorkplan(row.workplan),
  };
}

function summary(row: Row, rag: RagView | undefined): IdeaSummary {
  return {
    ...ideaContext(row),
    ...objectiveFrom(row),
    title: str(row, "title"),
    proposerName: str(nested(row, "proposer"), "name"),
    rag: rag?.effective ?? null,
    updatedAt: str(row, "updated_at"),
    createdAt: str(row, "created_at"),
  };
}

export async function loadMember(
  db: BdpmDb,
  userId: string,
): Promise<{ email: string; displayName: string; roles: Role[] } | null> {
  const member = await maybeRow(db.from("members").select("user_id,email,display_name").eq("user_id", userId).maybeSingle());
  if (!member) return null;
  const roleRows = await rows(db.from("member_roles").select("role").eq("user_id", userId));
  return {
    email: str(member, "email"),
    displayName: str(member, "display_name"),
    roles: roleRows.map((row) => str(row, "role") as Role),
  };
}

export async function listMembers(db: BdpmDb): Promise<Member[]> {
  const [memberRows, roleRows] = await Promise.all([
    rows(db.from("members").select("user_id,email,display_name").order("display_name", { ascending: true })),
    rows(db.from("member_roles").select("user_id,role")),
  ]);
  return memberRows.map((row) => ({
    userId: str(row, "user_id"),
    email: str(row, "email"),
    displayName: str(row, "display_name"),
    roles: roleRows.filter((role) => role.user_id === row.user_id).map((role) => str(role, "role") as Role),
  }));
}

export async function getConfig(db: BdpmDb): Promise<BdpmConfig> {
  const names = ["criteria", "rag", "approval", "closing", "feedback", "kpi"] as const;
  const tables = await Promise.all(names.map((name) => rows(db.from(`config_${name}`).select("key,value,version"))));
  const [criteria, rag, approval, closing, feedback, kpi] = tables as [Row[], Row[], Row[], Row[], Row[], Row[]];
  const byKey = (list: Row[]) => Object.fromEntries(list.map((row) => [str(row, "key"), row.value]));
  const single = (list: Row[]) => list.find((row) => row.key === "default")?.value;
  const items = (key: string) => {
    const value = kpi.find((row) => row.key === key)?.value as { items?: unknown } | undefined;
    return Array.isArray(value?.items) ? value.items : [];
  };
  const version = Math.max(1, ...tables.flat().map((row) => (typeof row.version === "number" ? row.version : 1)));
  return {
    version,
    criteria: byKey(criteria) as unknown as ConfigCriteria,
    rag: single(rag) as BdpmConfig["rag"],
    approval: single(approval) as BdpmConfig["approval"],
    closing: single(closing) as BdpmConfig["closing"],
    feedback: single(feedback) as BdpmConfig["feedback"],
    kpi: { bd: items("bd"), pm: items("pm") } as BdpmConfig["kpi"],
  };
}

export async function listProposers(db: BdpmDb, q: string): Promise<Proposer[]> {
  let query = db.from("proposers").select(columns(PROPOSER));
  const term = q.trim();
  // Escape LIKE wildcards (backslash first) so "50%" or "a_b" match literally.
  if (term) query = query.ilike("name", `%${term.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`);
  const found = await rows(query.order("name", { ascending: true }).limit(50));
  return found.map((row) => pick<Proposer>(row, PROPOSER));
}

export async function getStageContext(db: BdpmDb, ideaId: string): Promise<StageContext> {
  return ideaContext(await oneRow(db.from("ideas").select(IDEA_CORE).eq("id", ideaId).maybeSingle()));
}

export async function ragFor(
  db: BdpmDb,
  ideaIds: string[],
  config: ConfigRag,
  today: string,
  knownCosts?: CostEntry[],
): Promise<Map<string, RagView>> {
  const views = new Map<string, RagView>();
  if (ideaIds.length === 0) return views;
  const [taskRows, costRows, escalationRows, stateRows] = await Promise.all([
    rows(db.from("tasks").select("idea_id,due_on,status").in("idea_id", ideaIds).neq("status", "selesai")),
    knownCosts
      ? Promise.resolve(knownCosts.map((entry) => ({ idea_id: ideaIds[0], kind: entry.kind, amount_rp: entry.amountRp })))
      : rows(db.from("cost_entries").select("idea_id,kind,amount_rp").in("idea_id", ideaIds)),
    rows(db.from("escalations").select("idea_id").in("idea_id", ideaIds).eq("status", "terbuka")),
    rows(db.from("rag_states").select("idea_id,override_color,override_reason").in("idea_id", ideaIds)),
  ]);
  for (const id of ideaIds) {
    const mine = (list: Row[]) => list.filter((row) => row.idea_id === id);
    const sum = (kind: string) =>
      mine(costRows)
        .filter((row) => row.kind === kind)
        .reduce((total, row) => total + Number(row.amount_rp ?? 0), 0);
    const state = mine(stateRows)[0];
    views.set(
      id,
      computeRag(
        {
          tasks: mine(taskRows).map((row) => ({
            dueOn: typeof row.due_on === "string" ? row.due_on : null,
            status: str(row, "status") as Task["status"],
          })),
          plannedRp: sum("rencana"),
          actualRp: sum("realisasi"),
          openEscalations: mine(escalationRows).length,
          override:
            state && typeof state.override_color === "string"
              ? {
                  color: state.override_color as RagView["computed"],
                  reason: typeof state.override_reason === "string" ? state.override_reason : null,
                }
              : null,
          today,
        },
        config,
      ),
    );
  }
  return views;
}

const isBoardStage = (stage: Stage): boolean => BOARD_STAGES.includes(stage);

export async function listIdeas(
  db: BdpmDb,
  filter: { stage: Stage | null; status: IdeaStatus | null },
  config: ConfigRag,
  today: string,
): Promise<IdeaSummary[]> {
  let query = db.from("ideas").select(`${IDEA_CORE},proposer:proposers(name)`);
  if (filter.stage) query = query.eq("current_stage", filter.stage);
  if (filter.status) query = query.eq("status", filter.status);
  const found = await rows(query.order("updated_at", { ascending: false }).limit(MAX_IDEAS));
  const boardIds = found.filter((row) => isBoardStage(str(row, "current_stage") as Stage)).map((row) => str(row, "id"));
  const rag = await ragFor(db, boardIds, config, today);
  return found.map((row) => summary(row, rag.get(str(row, "id"))));
}

export async function listMonthlyCost(db: BdpmDb): Promise<MonthlyCost[]> {
  const found = await rows(db.from("monthly_cost").select("month,planned_rp,actual_rp").order("month", { ascending: true }));
  return found.map((row) => ({
    month: str(row, "month"),
    plannedRp: Number(row.planned_rp ?? 0),
    actualRp: Number(row.actual_rp ?? 0),
  }));
}

export async function getIdeaDetail(
  db: BdpmDb,
  ideaId: string,
  actor: Actor,
  config: BdpmConfig,
  today: string,
): Promise<IdeaDetail> {
  const row = await oneRow(
    db.from("ideas").select(`${IDEA_CORE},proposer:proposers(${columns(PROPOSER)})`).eq("id", ideaId).maybeSingle(),
  );
  const context = ideaContext(row);
  const [interviews, scqa, programDoc, latest, notice, rag] = await Promise.all([
    rows(db.from("interviews").select(columns(INTERVIEW)).eq("idea_id", ideaId).order("held_on", { ascending: true })),
    maybeRow(db.from("scqa").select(columns(SCQA)).eq("idea_id", ideaId).maybeSingle()),
    maybeRow(db.from("program_docs").select(columns(PROGRAM_DOC)).eq("idea_id", ideaId).maybeSingle()),
    rows(db.from("stage_transitions").select(columns(TRANSITION)).eq("idea_id", ideaId).order("created_at", { ascending: false }).limit(1)),
    getRejectionNotice(db, ideaId),
    isBoardStage(context.currentStage) ? ragFor(db, [ideaId], config.rag, today) : Promise.resolve(new Map<string, RagView>()),
  ]);
  const ragView = rag.get(ideaId) ?? null;
  return {
    ...summary(row, ragView ?? undefined),
    summary: str(row, "summary"),
    proposer: pick<Proposer>(nested(row, "proposer"), PROPOSER),
    interviews: interviews.map((item) => pick<Interview>(item, INTERVIEW)),
    scqa: scqa ? scqaOut(scqa) : null,
    programDoc: programDoc ? pick<ProgramDoc>(programDoc, PROGRAM_DOC) : null,
    latestTransition: latest[0] ? pick<StageTransition>(latest[0], TRANSITION) : null,
    allowedActions: allowedActions(context, actor, config.criteria),
    ragView,
    rejectionNotice: notice,
  };
}

function scqaOut(row: Row): Scqa {
  const out = pick<Scqa>(row, SCQA);
  return {
    ...out,
    situation: out.situation ?? "",
    complication: out.complication ?? "",
    question: out.question ?? "",
    answer: out.answer ?? "",
  };
}

async function assertRole(db: BdpmDb, userId: string, role: Role, path: string): Promise<void> {
  const found = await maybeRow(
    db.from("member_roles").select("user_id").eq("user_id", userId).eq("role", role).maybeSingle(),
  );
  if (!found) throw invalid(path, `harus member dengan peran ${role}`);
}

export async function createIdea(db: BdpmDb, actor: Actor, input: CreateIdeaInput): Promise<string> {
  let atasanId = input.atasanId;
  if (atasanId === undefined) {
    if (!actor.roles.includes("atasan")) throw invalid("atasanId", "wajib diisi");
    atasanId = actor.userId;
  }
  const fresh = "id" in input.proposer ? null : input.proposer;
  const data = await rpcData(
    db.rpc("create_idea", {
      p_title: input.title,
      p_summary: input.summary,
      p_atasan_id: atasanId,
      p_proposer_id: "id" in input.proposer ? input.proposer.id : null,
      p_proposer_name: fresh?.name ?? null,
      p_proposer_contact: fresh?.contact ?? null,
      p_proposer_organization: fresh?.organization ?? null,
      p_proposer_notes: fresh?.notes ?? null,
    }),
  );
  if (typeof data !== "string") throw notFound();
  const objective = Object.fromEntries(OBJECTIVE_KEYS.filter((k) => input[k] !== undefined).map((k) => [k, input[k]]));
  if (Object.keys(objective).length > 0) {
    await oneRow(db.from("ideas").update(toDbRow(objective)).eq("id", data).select("id").maybeSingle());
  }
  return data;
}

export async function updateIdea(db: BdpmDb, ideaId: string, input: UpdateIdeaInput): Promise<void> {
  if (typeof input.pmId === "string") await assertRole(db, input.pmId, "pm", "pmId");
  if (input.atasanId !== undefined) await assertRole(db, input.atasanId, "atasan", "atasanId");
  const { expectedUpdatedAt, ...patch } = input;
  const query = db.from("ideas").update(toDbRow(patch)).eq("id", ideaId);
  if (expectedUpdatedAt === undefined) {
    await oneRow(query.select("id").maybeSingle());
    return;
  }
  if (await maybeRow(query.eq("updated_at", expectedUpdatedAt).select("id").maybeSingle())) return;
  const current = await oneRow(db.from("ideas").select("updated_at").eq("id", ideaId).maybeSingle());
  throw current.updated_at === expectedUpdatedAt ? notFound() : conflict();
}

/** Status serah terima ke user, untuk syarat menutup proyek. */
export async function getHandover(db: BdpmDb, ideaId: string): Promise<WorkplanHandover> {
  const row = await oneRow(db.from("ideas").select("workplan").eq("id", ideaId).maybeSingle());
  return normalizeWorkplan(row.workplan).handover;
}

/** Hapus proyek beserta seluruh isinya lewat RPC (database menolak bila bukan atasan). */
export async function deleteIdea(db: BdpmDb, ideaId: string): Promise<void> {
  await rpcData(db.rpc("delete_idea", { p_idea_id: ideaId }));
}

export async function listTransitions(db: BdpmDb, ideaId: string): Promise<StageTransition[]> {
  const found = await rows(
    db.from("stage_transitions").select(columns(TRANSITION)).eq("idea_id", ideaId).order("created_at", { ascending: true }),
  );
  return found.map((row) => pick<StageTransition>(row, TRANSITION));
}

export interface AppliedTransition {
  transitionId: string;
  rejectionNoticeId: string | null;
  escalationId: string | null;
}

export async function applyTransition(db: BdpmDb, ideaId: string, input: TransitionInput): Promise<AppliedTransition> {
  const data = (await rpcData(
    db.rpc("apply_transition", {
      p_idea_id: ideaId,
      p_decision: input.decision,
      p_to_stage: input.toStage,
      p_expected_from: input.expectedFromStage,
      p_reason: input.reason ?? null,
      p_resubmit: input.resubmitCondition ?? null,
    }),
  )) as Row | null;
  const id = (key: string) => (data && typeof data[key] === "string" ? (data[key] as string) : null);
  return { transitionId: id("transition_id") ?? "", rejectionNoticeId: id("rejection_notice_id"), escalationId: id("escalation_id") };
}

export async function getTransition(db: BdpmDb, id: string): Promise<StageTransition> {
  return pick<StageTransition>(
    await oneRow(db.from("stage_transitions").select(columns(TRANSITION)).eq("id", id).maybeSingle()),
    TRANSITION,
  );
}

export async function getEscalation(db: BdpmDb, id: string): Promise<Escalation> {
  return pick<Escalation>(await oneRow(db.from("escalations").select(columns(ESCALATION)).eq("id", id).maybeSingle()), ESCALATION);
}

export async function getRejectionNotice(db: BdpmDb, ideaId: string): Promise<RejectionNotice | null> {
  const found = await rows(
    db.from("rejection_notices").select(columns(REJECTION)).eq("idea_id", ideaId).order("created_at", { ascending: false }).limit(1),
  );
  return found[0] ? pick<RejectionNotice>(found[0], REJECTION) : null;
}

export async function createInterview(db: BdpmDb, ideaId: string, actor: Actor, input: InterviewInput): Promise<Interview> {
  const row = { ...input, ideaId, interviewerId: input.interviewerId ?? actor.userId };
  return pick<Interview>(
    await oneRow(db.from("interviews").insert(toDbRow(row)).select(columns(INTERVIEW)).maybeSingle()),
    INTERVIEW,
  );
}

export async function updateInterview(
  db: BdpmDb,
  ideaId: string,
  interviewId: string,
  input: Partial<InterviewInput>,
): Promise<Interview> {
  return pick<Interview>(
    await oneRow(
      db.from("interviews").update(toDbRow(input)).eq("id", interviewId).eq("idea_id", ideaId).select(columns(INTERVIEW)).maybeSingle(),
    ),
    INTERVIEW,
  );
}

export async function upsertScqa(db: BdpmDb, ideaId: string, actor: Actor, input: ScqaInput): Promise<Scqa> {
  const row = toDbRow({ ...input, ideaId, updatedBy: actor.userId, updatedAt: new Date().toISOString() });
  return scqaOut(await oneRow(db.from("scqa").upsert(row, { onConflict: "idea_id" }).select(columns(SCQA)).maybeSingle()));
}

export async function upsertProgramDoc(db: BdpmDb, ideaId: string, actor: Actor, input: ProgramDocInput): Promise<ProgramDoc> {
  const row = toDbRow({ ...input, ideaId, updatedBy: actor.userId, updatedAt: new Date().toISOString() });
  return pick<ProgramDoc>(
    await oneRow(db.from("program_docs").upsert(row, { onConflict: "idea_id" }).select(columns(PROGRAM_DOC)).maybeSingle()),
    PROGRAM_DOC,
  );
}

export async function listChildren<K extends ChildKind>(db: BdpmDb, kind: K, ideaId: string): Promise<ChildTypes[K][]> {
  const spec = CHILDREN[kind];
  const found = await rows(db.from(spec.table).select(columns(spec.keys)).eq("idea_id", ideaId).order(spec.order, { ascending: true }));
  return found.map((row) => pick<ChildTypes[K]>(row, spec.keys));
}

export async function createChild<K extends ChildKind>(
  db: BdpmDb,
  kind: K,
  ideaId: string,
  input: object,
): Promise<ChildTypes[K]> {
  const spec = CHILDREN[kind];
  const row = await oneRow(db.from(spec.table).insert(toDbRow({ ...input, ideaId })).select(columns(spec.keys)).maybeSingle());
  return pick<ChildTypes[K]>(row, spec.keys);
}

export async function updateChild<K extends ChildKind>(
  db: BdpmDb,
  kind: K,
  ideaId: string,
  childId: string,
  input: object,
): Promise<ChildTypes[K]> {
  const spec = CHILDREN[kind];
  const row = await oneRow(
    db.from(spec.table).update(toDbRow(input)).eq("id", childId).eq("idea_id", ideaId).select(columns(spec.keys)).maybeSingle(),
  );
  return pick<ChildTypes[K]>(row, spec.keys);
}

export async function deleteChild(db: BdpmDb, kind: ChildKind, ideaId: string, childId: string): Promise<void> {
  const spec = CHILDREN[kind];
  await oneRow(db.from(spec.table).delete().eq("id", childId).eq("idea_id", ideaId).select("id").maybeSingle());
}

export async function assertChildOfIdea(db: BdpmDb, kind: ChildKind, ideaId: string, childId: string, path: string): Promise<void> {
  const found = await maybeRow(db.from(CHILDREN[kind].table).select("id").eq("id", childId).eq("idea_id", ideaId).maybeSingle());
  if (!found) throw invalid(path, "tidak ditemukan di ide ini");
}

export async function getBoard(db: BdpmDb, ideaId: string): Promise<BoardResponse> {
  const [sprints, backlog, tasks, risks] = await Promise.all([
    listChildren(db, "sprints", ideaId),
    listChildren(db, "backlog", ideaId),
    listChildren(db, "tasks", ideaId),
    listChildren(db, "risks", ideaId),
  ]);
  return { sprints, backlog, tasks, risks };
}

export async function getMonitoring(db: BdpmDb, ideaId: string, config: ConfigRag, today: string): Promise<MonitoringResponse> {
  const [costEntries, weeklyReports] = await Promise.all([
    listChildren(db, "costEntries", ideaId),
    listChildren(db, "weeklyReports", ideaId),
  ]);
  const rag = await ragFor(db, [ideaId], config, today, costEntries);
  const sum = (kind: CostEntry["kind"]) =>
    costEntries.filter((entry) => entry.kind === kind).reduce((total, entry) => total + Number(entry.amountRp), 0);
  const view = rag.get(ideaId);
  if (!view) throw notFound();
  return {
    plannedRp: sum("rencana"),
    actualRp: sum("realisasi"),
    costPct: view.costPct,
    lateDays: view.lateDays,
    rag: view,
    costEntries,
    weeklyReports,
  };
}

export async function upsertRagOverride(
  db: BdpmDb,
  ideaId: string,
  actor: Actor,
  input: RagOverrideInput,
  config: ConfigRag,
  today: string,
): Promise<RagView> {
  const row = {
    ideaId,
    overrideColor: input.color,
    overrideReason: input.color === null ? null : input.reason,
    updatedBy: actor.userId,
    updatedAt: new Date().toISOString(),
  };
  await oneRow(db.from("rag_states").upsert(toDbRow(row), { onConflict: "idea_id" }).select("idea_id").maybeSingle());
  const view = (await ragFor(db, [ideaId], config, today)).get(ideaId);
  if (!view) throw notFound();
  return view;
}

export async function createScopeChange(db: BdpmDb, ideaId: string, actor: Actor, input: ScopeChangeInput): Promise<ScopeChange> {
  const row = toDbRow({ ...input, ideaId, proposedBy: actor.userId, status: "diajukan" });
  return pick<ScopeChange>(await oneRow(db.from("scope_changes").insert(row).select(columns(SCOPE_CHANGE)).maybeSingle()), SCOPE_CHANGE);
}

export async function listScopeChanges(db: BdpmDb, ideaId: string): Promise<ScopeChange[]> {
  const found = await rows(
    db.from("scope_changes").select(columns(SCOPE_CHANGE)).eq("idea_id", ideaId).order("created_at", { ascending: false }),
  );
  return found.map((row) => pick<ScopeChange>(row, SCOPE_CHANGE));
}

export async function decideScopeChange(
  db: BdpmDb,
  ideaId: string,
  changeId: string,
  actor: Actor,
  input: ScopeDecisionInput,
): Promise<ScopeChange> {
  const current = await oneRow(db.from("scope_changes").select("id,status").eq("id", changeId).eq("idea_id", ideaId).maybeSingle());
  if (current.status !== "diajukan") throw conflict();
  const row = toDbRow({
    status: input.approve ? "disetujui" : "ditolak",
    decisionNote: input.note ?? null,
    decidedBy: actor.userId,
    decidedAt: new Date().toISOString(),
  });
  return pick<ScopeChange>(
    await oneRow(
      db.from("scope_changes").update(row).eq("id", changeId).eq("idea_id", ideaId).eq("status", "diajukan").select(columns(SCOPE_CHANGE)).maybeSingle(),
    ),
    SCOPE_CHANGE,
  );
}

export async function listEscalations(db: BdpmDb, ideaId: string): Promise<Escalation[]> {
  const found = await rows(db.from("escalations").select(columns(ESCALATION)).eq("idea_id", ideaId).order("created_at", { ascending: false }));
  return found.map((row) => pick<Escalation>(row, ESCALATION));
}

export async function decideEscalation(
  db: BdpmDb,
  ideaId: string,
  escalationId: string,
  actor: Actor,
  input: EscalationDecisionInput,
): Promise<Escalation> {
  const current = await oneRow(
    db.from("escalations").select("id,status,assignee_id").eq("id", escalationId).eq("idea_id", ideaId).maybeSingle(),
  );
  if (current.assignee_id !== actor.userId || !actor.roles.includes("atasan")) throw forbidden();
  if (current.status !== "terbuka") throw conflict();
  const row = toDbRow({ status: "diputus", decision: input.decision, decidedAt: new Date().toISOString() });
  return pick<Escalation>(
    await oneRow(db.from("escalations").update(row).eq("id", escalationId).eq("status", "terbuka").select(columns(ESCALATION)).maybeSingle()),
    ESCALATION,
  );
}

const EMPTY_CLOSING: Closing = {
  handoverNotes: null,
  finalTestResult: null,
  targetVsActual: null,
  lessons: null,
  mentoringPlan: null,
  mentoringPicId: null,
  preparedBy: null,
  signedOffBy: null,
  signedOffAt: null,
};

export async function getClosing(db: BdpmDb, ideaId: string): Promise<Closing> {
  const row = await maybeRow(db.from("closings").select(columns(CLOSING)).eq("idea_id", ideaId).maybeSingle());
  return row ? pick<Closing>(row, CLOSING) : EMPTY_CLOSING;
}

export async function upsertClosing(db: BdpmDb, ideaId: string, actor: Actor, input: ClosingInput): Promise<Closing> {
  const current = await maybeRow(db.from("closings").select("idea_id,signed_off_by").eq("idea_id", ideaId).maybeSingle());
  if (current?.signed_off_by) throw conflict("Penutupan sudah ditandatangani, jadi isinya tidak bisa diubah lagi.");
  const row = toDbRow({ ...input, ideaId, preparedBy: actor.userId, updatedAt: new Date().toISOString() });
  return pick<Closing>(await oneRow(db.from("closings").upsert(row, { onConflict: "idea_id" }).select(columns(CLOSING)).maybeSingle()), CLOSING);
}

const SIGN_OFF_NEEDS = ["handoverNotes", "finalTestResult", "targetVsActual", "lessons", "mentoringPlan", "mentoringPicId", "preparedBy"] as const;

export async function signOffClosing(db: BdpmDb, ideaId: string, actor: Actor): Promise<Closing> {
  const current = await maybeRow(db.from("closings").select(columns([...SIGN_OFF_NEEDS, "signedOffBy"])).eq("idea_id", ideaId).maybeSingle());
  if (!current) throw conflict("Penutupan belum diisi. Minta PM mengisi dan menyimpannya dulu, baru ditandatangani.");
  if (current.signed_off_by) throw conflict("Penutupan sudah ditandatangani. Muat ulang halaman untuk melihatnya.");
  // Setelah ditandatangani isinya terkunci, jadi yang belum lengkap harus ditolak di sini.
  const missing = SIGN_OFF_NEEDS.map(snake).filter((key) => !str(current, key).trim());
  if (missing.length > 0) throw new BdpmHttpError(422, { status: "criteria_unmet", missing: missing.map((key) => `closing.${key}`) });
  return pick<Closing>(
    await oneRow(db.from("closings").update({ signed_off_by: actor.userId }).eq("idea_id", ideaId).select(columns(CLOSING)).maybeSingle()),
    CLOSING,
  );
}

/** Weekly report terakhir per ide (untuk halaman Weekly). */
export async function latestWeeklyReports(db: BdpmDb): Promise<{ ideaId: string; report: WeeklyReport }[]> {
  const keys = ["ideaId", ...CHILDREN.weeklyReports.keys];
  const found = await rows(db.from("weekly_reports").select(columns(keys)).order("week_start", { ascending: false }).limit(500));
  const seen = new Map<string, WeeklyReport>();
  for (const row of found) {
    const ideaId = str(row, "idea_id");
    if (!seen.has(ideaId)) seen.set(ideaId, pick<WeeklyReport>(row, CHILDREN.weeklyReports.keys));
  }
  return [...seen.entries()].map(([ideaId, report]) => ({ ideaId, report }));
}

/** Eskalasi yang masih terbuka (keputusan menunggu atasan). */
export async function listOpenEscalations(db: BdpmDb): Promise<Escalation[]> {
  const found = await rows(db.from("escalations").select(columns(ESCALATION)).eq("status", "terbuka").order("created_at", { ascending: true }).limit(200));
  return found.map((row) => pick<Escalation>(row, ESCALATION));
}

/** Tabelnya belum dibuat (migrasi dijalankan manual). */
const tableMissing = (error: unknown): boolean =>
  error instanceof BdpmDbError && (error.code === "PGRST205" || error.code === "42P01");

/** Arsip notulen weekly tim, terbaru di atas. `ready: false` = tabelnya belum ada di database. */
export async function listNotulen(db: BdpmDb): Promise<{ ready: boolean; notulen: NotulenItem[] }> {
  try {
    const found = await rows(db.from("weekly_notulen").select(columns(NOTULEN)).order("meeting_on", { ascending: false }).order("created_at", { ascending: false }).limit(200));
    return { ready: true, notulen: found.map((row) => pick<NotulenItem>(row, NOTULEN)) };
  } catch (error) {
    if (tableMissing(error)) return { ready: false, notulen: [] };
    throw error;
  }
}

export async function getNotulen(db: BdpmDb, id: string): Promise<NotulenFull> {
  const keys = [...NOTULEN, "markdown"];
  return pick<NotulenFull>(await oneRow(db.from("weekly_notulen").select(columns(keys)).eq("id", id).maybeSingle()), keys);
}

export async function createNotulen(db: BdpmDb, actor: Actor, input: NotulenInput): Promise<NotulenItem> {
  try {
    return pick<NotulenItem>(
      await oneRow(db.from("weekly_notulen").insert(toDbRow({ ...input, createdBy: actor.userId })).select(columns(NOTULEN)).maybeSingle()),
      NOTULEN,
    );
  } catch (error) {
    if (tableMissing(error)) throw new BdpmHttpError(503, { status: "unavailable" });
    throw error;
  }
}

/** Hanya pembuatnya atau atasan (diperiksa database). */
export async function deleteNotulen(db: BdpmDb, id: string): Promise<void> {
  await oneRow(db.from("weekly_notulen").delete().eq("id", id).select("id").maybeSingle());
}

/** Tindak lanjut rapat yang tidak dibatalkan, terbaru di atas. `ready: false` = tabelnya belum ada di database. */
export async function listFollowUps(db: BdpmDb): Promise<{ ready: boolean; followUps: FollowUp[] }> {
  try {
    // Yang terbuka diambil terpisah supaya tidak pernah terpotong oleh riwayat yang sudah selesai.
    const [open, done] = await Promise.all([
      rows(db.from("follow_ups").select(columns(FOLLOW_UP)).eq("status", "terbuka").order("due_on", { ascending: true }).limit(500)),
      rows(db.from("follow_ups").select(columns(FOLLOW_UP)).eq("status", "selesai").order("done_on", { ascending: false }).limit(200)),
    ]);
    return { ready: true, followUps: [...open, ...done].map((row) => pick<FollowUp>(row, FOLLOW_UP)) };
  } catch (error) {
    if (tableMissing(error)) return { ready: false, followUps: [] };
    throw error;
  }
}

export async function createFollowUp(db: BdpmDb, actor: Actor, input: FollowUpInput): Promise<FollowUp> {
  try {
    return pick<FollowUp>(
      await oneRow(db.from("follow_ups").insert(toDbRow({ ...input, createdBy: actor.userId })).select(columns(FOLLOW_UP)).maybeSingle()),
      FOLLOW_UP,
    );
  } catch (error) {
    if (tableMissing(error)) throw new BdpmHttpError(503, { status: "unavailable" });
    throw error;
  }
}

/** Yang ditugasi hanya menandai selesai; isi tugas diubah pembuatnya atau atasan (diperiksa lagi di database). */
export async function updateFollowUp(db: BdpmDb, actor: Actor, id: string, input: FollowUpPatch): Promise<FollowUp> {
  const current = await oneRow(db.from("follow_ups").select("owner_id,created_by").eq("id", id).maybeSingle());
  const manages = current.created_by === actor.userId || actor.roles.includes("atasan");
  const onlyDone = Object.keys(input).every((key) => key === "status") && input.status !== "batal";
  if (!manages && !(current.owner_id === actor.userId && onlyDone)) throw forbidden();
  return pick<FollowUp>(
    await oneRow(db.from("follow_ups").update(toDbRow(input)).eq("id", id).select(columns(FOLLOW_UP)).maybeSingle()),
    FOLLOW_UP,
  );
}

/** Hentikan proyek dari tahap mana pun lewat RPC (database menolak bila bukan atasan). */
export async function stopIdea(db: BdpmDb, ideaId: string, reason: string): Promise<void> {
  await rpcData(db.rpc("stop_idea", { p_idea_id: ideaId, p_reason: reason }));
}

export async function listMyWork(db: BdpmDb, actor: Actor): Promise<MyWorkResponse> {
  const taskKeys = ["ideaId", ...CHILDREN.tasks.keys];
  const scopeKeys = ["ideaId", ...SCOPE_CHANGE];
  const [tasks, scopeChanges] = await Promise.all([
    rows(db.from("tasks").select(columns(taskKeys)).eq("pic_user_id", actor.userId).neq("status", "selesai").order("due_on", { ascending: true }).limit(200)),
    actor.roles.includes("atasan")
      ? rows(db.from("scope_changes").select(columns(scopeKeys)).eq("status", "diajukan").order("created_at", { ascending: true }).limit(200))
      : Promise.resolve([]),
  ]);
  return {
    tasks: tasks.map((row) => pick<MyWorkResponse["tasks"][number]>(row, taskKeys)),
    scopeChanges: scopeChanges.map((row) => pick<MyWorkResponse["scopeChanges"][number]>(row, scopeKeys)),
  };
}
