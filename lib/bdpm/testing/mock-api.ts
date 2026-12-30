/** Test-only fixture and in-memory adapter. Do not import from app runtime (app/, components/, source.ts, auth.ts). */
import type { ApiResult, BdpmApi } from "../api";
import type * as T from "../types";
import { STAGES } from "../types";
import { todayWib } from "../messages";
import { rollupByMonth } from "../rollup";

const KEY = "bdpm-mock-v1";

const member: T.Member = {
  userId: "riski",
  email: "riski@redigma.id",
  displayName: "Riski Setiadi",
  roles: ["bd", "pm", "atasan"],
};

const defaultActor: T.Actor = { ...member };

type Edge = T.AllowedAction & { from: T.Stage };

const edges: readonly Edge[] = [
  { from: "wawancara", decision: "go", toStage: "saring", role: "bd", needsReason: false, criteriaKey: null },
  { from: "wawancara", decision: "no_go", toStage: "tidak_dilanjutkan", role: "bd", needsReason: true, criteriaKey: null },
  { from: "saring", decision: "go", toStage: "validasi_scqa", role: "bd", needsReason: false, criteriaKey: null },
  { from: "saring", decision: "no_go", toStage: "tidak_dilanjutkan", role: "bd", needsReason: true, criteriaKey: null },
  { from: "validasi_scqa", decision: "go", toStage: "keputusan", role: "bd", needsReason: false, criteriaKey: "scqa_complete" },
  { from: "validasi_scqa", decision: "no_go", toStage: "tidak_dilanjutkan", role: "bd", needsReason: true, criteriaKey: null },
  { from: "keputusan", decision: "go", toStage: "dokumen_kejelasan", role: "atasan", needsReason: false, criteriaKey: "t3_go" },
  { from: "keputusan", decision: "no_go", toStage: "tidak_dilanjutkan", role: "atasan", needsReason: true, criteriaKey: null },
  { from: "keputusan", decision: "return", toStage: "validasi_scqa", role: "atasan", needsReason: true, criteriaKey: null },
  { from: "dokumen_kejelasan", decision: "go", toStage: "perencanaan", role: "bd", needsReason: false, criteriaKey: "t4_go" },
  { from: "dokumen_kejelasan", decision: "return", toStage: "keputusan", role: "atasan", needsReason: true, criteriaKey: null },
  { from: "perencanaan", decision: "go", toStage: "pelaksanaan", role: "pm", needsReason: false, criteriaKey: null },
  { from: "pelaksanaan", decision: "go", toStage: "pemantauan", role: "pm", needsReason: false, criteriaKey: null },
  { from: "pemantauan", decision: "return", toStage: "pelaksanaan", role: "pm", needsReason: true, criteriaKey: null },
  { from: "pelaksanaan", decision: "escalate", toStage: "pelaksanaan", role: "pm", needsReason: true, criteriaKey: null },
  { from: "pemantauan", decision: "escalate", toStage: "pemantauan", role: "pm", needsReason: true, criteriaKey: null },
  { from: "pemantauan", decision: "close", toStage: "penutupan", role: "pm", needsReason: false, criteriaKey: null },
  { from: "penutupan", decision: "return", toStage: "pemantauan", role: "atasan", needsReason: true, criteriaKey: null },
  { from: "penutupan", decision: "close", toStage: "selesai", role: "atasan", needsReason: false, criteriaKey: "closing_signed" },
];

const criteria: Record<T.CriteriaKey, readonly string[]> = {
  scqa_complete: [
    "scqa.situation",
    "scqa.complication",
    "scqa.question",
    "scqa.answer",
  ],
  t3_go: [
    "scqa.situation",
    "scqa.complication",
    "scqa.question",
    "scqa.answer",
    "program_doc.target_metrics",
    "program_doc.scope_in",
    "program_doc.scope_out",
    "program_doc.cost_estimate_rp",
    "program_doc.benefit_estimate",
  ],
  t4_go: [
    "program_doc.problem",
    "program_doc.goal",
    "program_doc.target_metrics",
    "program_doc.scope_in",
    "program_doc.scope_out",
    "program_doc.cost_estimate_rp",
    "program_doc.benefit_estimate",
    "program_doc.big_plan_flow",
    "program_doc.big_plan_milestones",
    "program_doc.big_plan_budget_rp",
    "idea.pm_id",
  ],
  closing_signed: [
    "closing.handover_notes",
    "closing.final_test_result",
    "closing.target_vs_actual",
    "closing.lessons",
    "closing.mentoring_plan",
    "closing.mentoring_pic_id",
    "closing.prepared_by",
    "closing.signed_off_by",
  ],
};

interface StoredIdea {
  id: string;
  title: string;
  summary: string;
  proposer: T.Proposer;
  currentStage: T.Stage;
  status: T.IdeaStatus;
  bdId: string;
  pmId: string | null;
  atasanId: string;
  createdAt: string;
  updatedAt: string;
  interviews: T.Interview[];
  scqa: T.Scqa | null;
  programDoc: T.ProgramDoc | null;
  transitions: T.StageTransition[];
  sprints: T.Sprint[];
  backlog: T.BacklogItem[];
  tasks: T.Task[];
  risks: T.Risk[];
  weeklyReports: T.WeeklyReport[];
  costEntries: T.CostEntry[];
  escalations: T.Escalation[];
  closing: T.Closing;
  ragOverride: T.RagColor | null;
  ragOverrideReason: string | null;
  rejectionNotice: T.RejectionNotice | null;
  scopeChanges: T.ScopeChange[];
}

interface State {
  counter: number;
  ideas: StoredIdea[];
}

const emptyClosing = (): T.Closing => ({
  handoverNotes: null,
  finalTestResult: null,
  targetVsActual: null,
  lessons: null,
  mentoringPlan: null,
  mentoringPicId: null,
  preparedBy: null,
  signedOffBy: null,
  signedOffAt: null,
});

const invalid = (path: string, message: string): T.ApiError => ({
  status: "invalid",
  issues: [{ path, message }],
});

const present = (value: unknown): boolean =>
  typeof value === "number" ? Number.isFinite(value) : typeof value === "string" && value.trim() !== "";

const isErr = (value: StoredIdea | T.ApiError): value is T.ApiError => !("currentStage" in value);

const validDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

const EXECUTION: T.Stage[] = ["perencanaan", "pelaksanaan", "pemantauan", "penutupan"];
const noneChanged = (input: object): boolean => Object.values(input).every((value) => value === undefined);

export function createMockApi(opts: {
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  now?: () => Date;
  actor?: T.Actor;
  delayMs?: number;
  fail?: "unavailable" | null;
} = {}): BdpmApi {
  const storage = opts.storage;
  const actor = opts.actor ?? defaultActor;
  const now = opts.now ?? (() => new Date());
  const roster = (): T.Member[] =>
    actor.userId === member.userId
      ? [member]
      : [member, { userId: actor.userId, email: actor.email, displayName: actor.displayName, roles: actor.roles }];
  const isMemberId = (id: string | null | undefined): boolean => !id || roster().some((entry) => entry.userId === id);
  const newest = (): StoredIdea[] =>
    [...state.ideas].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id)).slice(0, 500);
  let state: State = { counter: 0, ideas: [] };

  // Re-read when another tab changed storage, so several tabs behave like one
  // shared backend. Unchanged storage keeps the same object, so in-flight calls
  // in this tab never write to a stale copy.
  let lastRaw: string | null = null;
  const load = (): void => {
    if (!storage) return;
    try {
      const raw = storage.getItem(KEY);
      if (raw && raw !== lastRaw) {
        state = JSON.parse(raw) as State;
        for (const idea of state.ideas) idea.scopeChanges ??= [];
      }
      lastRaw = raw;
    } catch {
      state = { counter: 0, ideas: [] };
    }
  };
  load();

  const stamp = (): string => now().toISOString();
  const nextId = (prefix: string): string => `${prefix}-${++state.counter}`;
  const save = (): void => {
    if (!storage) return;
    lastRaw = JSON.stringify(state);
    storage.setItem(KEY, lastRaw);
  };
  const wait = async (): Promise<T.ApiError | null> => {
    if (opts.delayMs) await new Promise<void>((resolve) => setTimeout(resolve, opts.delayMs));
    load();
    return opts.fail ? { status: opts.fail } : null;
  };
  const find = (id: string): StoredIdea | undefined => state.ideas.find((idea) => idea.id === id);
  const unavailable = async <P>(): Promise<ApiResult<P> | null> => {
    const failure = await wait();
    return failure;
  };
  const terminal = (idea: StoredIdea): boolean =>
    idea.currentStage === "selesai" || idea.currentStage === "tidak_dilanjutkan";
  const readonly = (): T.ApiError => ({ status: "forbidden", reason: "read_only" });
  const locked = (): T.ApiError => ({ status: "forbidden", reason: "stage_locked" });
  const denied = (): T.ApiError => ({ status: "forbidden" });
  const assigned = (idea: StoredIdea, role: T.Role): boolean =>
    actor.roles.includes(role) &&
    (role === "bd"
      ? actor.userId === idea.bdId
      : role === "atasan"
        ? actor.userId === idea.atasanId
        : actor.userId === idea.pmId);

  function facts(idea: StoredIdea): Record<string, unknown> {
    return {
      "scqa.situation": idea.scqa?.situation,
      "scqa.complication": idea.scqa?.complication,
      "scqa.question": idea.scqa?.question,
      "scqa.answer": idea.scqa?.answer,
      "program_doc.problem": idea.programDoc?.problem,
      "program_doc.goal": idea.programDoc?.goal,
      "program_doc.target_metrics": idea.programDoc?.targetMetrics,
      "program_doc.scope_in": idea.programDoc?.scopeIn,
      "program_doc.scope_out": idea.programDoc?.scopeOut,
      "program_doc.cost_estimate_rp": idea.programDoc?.costEstimateRp,
      "program_doc.benefit_estimate": idea.programDoc?.benefitEstimate,
      "program_doc.big_plan_flow": idea.programDoc?.bigPlanFlow,
      "program_doc.big_plan_milestones": idea.programDoc?.bigPlanMilestones,
      "program_doc.big_plan_budget_rp": idea.programDoc?.bigPlanBudgetRp,
      "idea.pm_id": idea.pmId,
      "closing.handover_notes": idea.closing.handoverNotes,
      "closing.final_test_result": idea.closing.finalTestResult,
      "closing.target_vs_actual": idea.closing.targetVsActual,
      "closing.lessons": idea.closing.lessons,
      "closing.mentoring_plan": idea.closing.mentoringPlan,
      "closing.mentoring_pic_id": idea.closing.mentoringPicId,
      "closing.prepared_by": idea.closing.preparedBy,
      "closing.signed_off_by": idea.closing.signedOffBy,
    };
  }

  function rag(idea: StoredIdea): T.RagView {
    const day = 86_400_000;
    const today = Date.parse(`${todayWib(now())}T00:00:00Z`);
    const lateDays = idea.tasks.reduce((max, task) => {
      if (task.status === "selesai" || !task.dueOn) return max;
      return Math.max(max, Math.floor((today - Date.parse(`${task.dueOn}T00:00:00Z`)) / day), 0);
    }, 0);
    const planned = idea.costEntries
      .filter((entry) => entry.kind === "rencana")
      .reduce((sum, entry) => sum + entry.amountRp, 0);
    const actual = idea.costEntries
      .filter((entry) => entry.kind === "realisasi")
      .reduce((sum, entry) => sum + entry.amountRp, 0);
    const costPct = planned === 0 ? null : Math.round((actual / planned) * 100);
    const open = idea.escalations.some((entry) => entry.status === "terbuka");
    const computed: T.RagColor =
      open || lateDays > 14 || (costPct !== null && costPct > 110)
        ? "merah"
        : lateDays > 7 || (costPct !== null && costPct > 100)
          ? "kuning"
          : "hijau";
    const reasons: string[] = [];
    if (lateDays > 0) reasons.push(`Tugas terlambat ${lateDays} hari`);
    if (costPct !== null) reasons.push(`Biaya terpakai ${costPct}%`);
    if (open) reasons.push("Ada eskalasi terbuka");
    return {
      computed,
      override: idea.ragOverride,
      overrideReason: idea.ragOverrideReason,
      effective: idea.ragOverride ?? computed,
      lateDays,
      costPct,
      reasons,
    };
  }

  function allowed(idea: StoredIdea): T.AllowedAction[] {
    if (terminal(idea)) return [];
    return edges
      .filter((edge) => edge.from === idea.currentStage && assigned(idea, edge.role))
      .map(({ decision, toStage, role, needsReason, criteriaKey }) => ({ decision, toStage, role, needsReason, criteriaKey }));
  }

  function detail(idea: StoredIdea): T.IdeaDetail {
    const ragView = EXECUTION.includes(idea.currentStage) ? rag(idea) : null;
    return {
      id: idea.id,
      title: idea.title,
      summary: idea.summary,
      proposerName: idea.proposer.name,
      proposer: idea.proposer,
      currentStage: idea.currentStage,
      status: idea.status,
      bdId: idea.bdId,
      pmId: idea.pmId,
      atasanId: idea.atasanId,
      rag: ragView?.effective ?? null,
      ragView,
      updatedAt: idea.updatedAt,
      createdAt: idea.createdAt,
      interviews: idea.interviews,
      scqa: idea.scqa,
      programDoc: idea.programDoc,
      latestTransition: idea.transitions.at(-1) ?? null,
      allowedActions: allowed(idea),
      rejectionNotice: idea.rejectionNotice,
    };
  }

  const summary = (idea: StoredIdea): T.IdeaSummary => {
    const value = detail(idea);
    return {
      id: value.id,
      title: value.title,
      proposerName: value.proposerName,
      currentStage: value.currentStage,
      status: value.status,
      bdId: value.bdId,
      pmId: value.pmId,
      atasanId: value.atasanId,
      rag: value.rag,
      updatedAt: value.updatedAt,
      createdAt: value.createdAt,
    };
  };

  async function writable(id: string): Promise<StoredIdea | T.ApiError> {
    const idea = find(id);
    if (!idea) return { status: "not_found" };
    if (terminal(idea)) return readonly();
    return idea;
  }

  async function executionWrite(id: string): Promise<StoredIdea | T.ApiError> {
    const result = await writable(id);
    if (isErr(result)) return result;
    if (!assigned(result, "pm")) return denied();
    if (!["perencanaan", "pelaksanaan", "pemantauan", "penutupan"].includes(result.currentStage))
      return locked();
    return result;
  }

  return {
    async me() {
      const failure = await unavailable<{ actor: T.Actor }>();
      return failure ?? { status: "ok", actor };
    },
    async members(role) {
      const failure = await unavailable<{ members: T.Member[] }>();
      if (failure) return failure;
      if (role !== undefined && !["bd", "pm", "atasan"].includes(role)) return invalid("role", "pilihan tidak dikenal");
      return { status: "ok", members: roster().filter((entry) => !role || entry.roles.includes(role)) };
    },
    async dashboard() {
      const failure = await unavailable<T.DashboardResponse>();
      if (failure) return failure;
      const byStage = Object.fromEntries(STAGES.map((stage) => [stage, 0])) as Record<T.Stage, number>;
      const byStatus: Record<T.IdeaStatus, number> = { aktif: 0, tidak_dilanjutkan: 0, selesai: 0 };
      const byRag: Record<T.RagColor, number> = { hijau: 0, kuning: 0, merah: 0 };
      for (const idea of state.ideas) {
        byStage[idea.currentStage]++;
        byStatus[idea.status]++;
        const color = summary(idea).rag;
        if (color) byRag[color]++;
      }
      const monthlyCost = rollupByMonth(state.ideas.flatMap((idea) => idea.costEntries));
      return { status: "ok", byStage, byStatus, byRag, monthlyCost, ideas: newest().map(summary) };
    },
    async listIdeas(query) {
      const failure = await unavailable<{ ideas: T.IdeaSummary[] }>();
      if (failure) return failure;
      return {
        status: "ok",
        ideas: newest()
          .filter((idea) => !query?.stage || idea.currentStage === query.stage)
          .filter((idea) => !query?.status || idea.status === query.status)
          .map(summary),
      };
    },
    async createIdea(input) {
      const failure = await unavailable<{ idea: T.IdeaDetail }>();
      if (failure) return failure;
      if (!input.title.trim()) return invalid("title", "Judul wajib diisi");
      if (!input.summary.trim()) return invalid("summary", "Ringkasan wajib diisi");
      if ("id" in input.proposer) return invalid("proposer.id", "Pengusul tidak ditemukan");
      if (!input.proposer.name.trim()) return invalid("proposer.name", "Nama pengusul wajib diisi");
      if (!input.proposer.contact.trim()) return invalid("proposer.contact", "Kontak pengusul wajib diisi");
      let atasanId = input.atasanId;
      if (!atasanId) {
        if (!actor.roles.includes("atasan")) return invalid("atasanId", "wajib diisi");
        atasanId = actor.userId;
      } else if (!roster().some((entry) => entry.userId === atasanId && entry.roles.includes("atasan"))) {
        return invalid("atasanId", "Atasan harus anggota dengan peran atasan");
      }
      const timestamp = stamp();
      const idea: StoredIdea = {
        id: nextId("ide"),
        title: input.title.trim(),
        summary: input.summary.trim(),
        proposer: {
          id: nextId("pengusul"),
          name: input.proposer.name.trim(),
          contact: input.proposer.contact.trim(),
          organization: input.proposer.organization?.trim() || null,
          notes: input.proposer.notes?.trim() || null,
        },
        currentStage: "wawancara",
        status: "aktif",
        bdId: actor.userId,
        pmId: null,
        atasanId,
        createdAt: timestamp,
        updatedAt: timestamp,
        interviews: [],
        scqa: null,
        programDoc: null,
        transitions: [],
        sprints: [],
        backlog: [],
        tasks: [],
        risks: [],
        weeklyReports: [],
        costEntries: [],
        escalations: [],
        scopeChanges: [],
        closing: emptyClosing(),
        ragOverride: null,
        ragOverrideReason: null,
        rejectionNotice: null,
      };
      state.ideas.push(idea);
      save();
      return { status: "ok", idea: detail(idea) };
    },
    async getIdea(id) {
      const failure = await unavailable<{ idea: T.IdeaDetail }>();
      if (failure) return failure;
      const idea = find(id);
      return idea ? { status: "ok", idea: detail(idea) } : { status: "not_found" };
    },
    async deleteIdea(id) {
      const failure = await unavailable<{ deleted: string }>();
      if (failure) return failure;
      if (!actor.roles.includes("atasan")) return denied();
      const before = state.ideas.length;
      state.ideas = state.ideas.filter((i) => i.id !== id);
      if (state.ideas.length === before) return { status: "not_found" };
      save();
      return { status: "ok", deleted: id };
    },
    async updateIdea(id, input) {
      const failure = await unavailable<{ idea: T.IdeaDetail }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (!assigned(result, "bd") && !assigned(result, "atasan")) return denied();
      if (noneChanged(input)) return invalid("", "tidak ada perubahan");
      if (input.title !== undefined) {
        if (!input.title.trim()) return invalid("title", "Judul wajib diisi");
        result.title = input.title.trim();
      }
      if (input.summary !== undefined) {
        if (!input.summary.trim()) return invalid("summary", "Ringkasan wajib diisi");
        result.summary = input.summary.trim();
      }
      const hasRole = (userId: string, role: T.Role) => roster().some((entry) => entry.userId === userId && entry.roles.includes(role));
      if (input.pmId && !hasRole(input.pmId, "pm")) return invalid("pmId", "tidak valid");
      if (input.atasanId && !hasRole(input.atasanId, "atasan")) return invalid("atasanId", "tidak valid");
      if (input.pmId !== undefined) result.pmId = input.pmId;
      if (input.atasanId !== undefined) result.atasanId = input.atasanId;
      result.updatedAt = stamp();
      save();
      return { status: "ok", idea: detail(result) };
    },
    async transitions(id) {
      const failure = await unavailable<{ transitions: T.StageTransition[] }>();
      if (failure) return failure;
      const idea = find(id);
      return idea ? { status: "ok", transitions: [...idea.transitions] } : { status: "not_found" };
    },
    async transition(id, input) {
      const failure = await unavailable<{
        idea: T.IdeaDetail;
        transition: T.StageTransition;
        rejectionNotice?: T.RejectionNotice;
        escalation?: T.Escalation;
      }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (input.expectedFromStage !== result.currentStage)
        return { status: "conflict", currentStage: result.currentStage };
      const edge = edges.find(
        (candidate) =>
          candidate.from === result.currentStage &&
          candidate.decision === input.decision &&
          candidate.toStage === input.toStage,
      );
      if (!edge) return { status: "illegal_transition", allowed: allowed(result) };
      if (!assigned(result, edge.role)) return denied();
      if (edge.needsReason && !input.reason?.trim()) return invalid("reason", "Alasan wajib diisi");
      if (edge.decision === "no_go" && !input.resubmitCondition?.trim())
        return invalid("resubmitCondition", "Syarat pengajuan ulang wajib diisi");
      const missing = edge.criteriaKey
        ? criteria[edge.criteriaKey].filter((key) => !present(facts(result)[key]))
        : [];
      if (missing.length) return { status: "criteria_unmet", missing: [...missing] };

      const timestamp = stamp();
      const transition: T.StageTransition = {
        id: nextId("transisi"),
        ideaId: result.id,
        fromStage: result.currentStage,
        toStage: edge.toStage,
        decision: edge.decision,
        deciderId: actor.userId,
        deciderRole: edge.role,
        reason: input.reason?.trim() || null,
        criteriaSnapshot: {
          result: edge.criteriaKey
            ? { key: edge.criteriaKey, ok: true, missing: [], configVersion: 1 }
            : null,
          configVersion: 1,
        },
        createdAt: timestamp,
      };
      result.transitions.push(transition);
      result.currentStage = edge.toStage;
      result.status =
        edge.toStage === "selesai"
          ? "selesai"
          : edge.toStage === "tidak_dilanjutkan"
            ? "tidak_dilanjutkan"
            : "aktif";
      result.updatedAt = timestamp;

      let rejectionNotice: T.RejectionNotice | undefined;
      if (edge.decision === "no_go") {
        rejectionNotice = {
          id: nextId("penolakan"),
          ideaId: result.id,
          recipientName: result.proposer.name,
          recipientContact: result.proposer.contact,
          body: `Terima kasih, ide belum dilanjutkan karena ${input.reason?.trim()}. Bisa diajukan ulang setelah ${input.resubmitCondition?.trim()}.`,
          channel: "dicatat",
          createdAt: timestamp,
        };
        result.rejectionNotice = rejectionNotice;
      }

      let escalation: T.Escalation | undefined;
      if (edge.decision === "escalate") {
        escalation = {
          id: nextId("eskalasi"),
          ideaId: result.id,
          question: input.reason?.trim() ?? "",
          requestedBy: actor.userId,
          assigneeId: result.atasanId,
          status: "terbuka",
          decision: null,
          decidedAt: null,
          createdAt: timestamp,
        };
        result.escalations.push(escalation);
      }
      save();
      return { status: "ok", idea: detail(result), transition, rejectionNotice, escalation };
    },
    async addInterview(id, input) {
      const failure = await unavailable<{ interview: T.Interview }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (!assigned(result, "bd")) return denied();
      if (!["wawancara", "saring"].includes(result.currentStage)) return locked();
      if (!validDate(input.heldOn)) return invalid("heldOn", "Tanggal wawancara tidak valid");
      if (!input.notes.trim()) return invalid("notes", "Catatan wawancara wajib diisi");
      const interview: T.Interview = {
        id: nextId("wawancara"),
        heldOn: input.heldOn,
        interviewerId: input.interviewerId ?? actor.userId,
        notes: input.notes.trim(),
        createdAt: stamp(),
      };
      result.interviews.push(interview);
      save();
      return { status: "ok", interview };
    },
    async saveScqa(id, input) {
      const failure = await unavailable<{ scqa: T.Scqa }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (!assigned(result, "bd")) return denied();
      if (!["validasi_scqa", "keputusan"].includes(result.currentStage)) return locked();
      const current = result.scqa ?? {
        situation: "",
        complication: "",
        question: "",
        answer: "",
        updatedAt: stamp(),
        updatedBy: actor.userId,
      };
      result.scqa = { ...current, ...input, updatedAt: stamp(), updatedBy: actor.userId };
      save();
      return { status: "ok", scqa: result.scqa };
    },
    async saveProgramDoc(id, input) {
      const failure = await unavailable<{ programDoc: T.ProgramDoc }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (!assigned(result, "bd") && !(result.pmId && assigned(result, "pm"))) return denied();
      if (!["validasi_scqa", "keputusan", "dokumen_kejelasan"].includes(result.currentStage)) return locked();
      for (const [key, value] of [
        ["costEstimateRp", input.costEstimateRp],
        ["bigPlanBudgetRp", input.bigPlanBudgetRp],
      ] as const)
        if (value != null && (!Number.isInteger(value) || value < 0))
          return invalid(key, "Nilai rupiah harus bilangan bulat non-negatif");
      const current: T.ProgramDoc = result.programDoc ?? {
        problem: null, goal: null, targetMetrics: null, scopeIn: null, scopeOut: null,
        costEstimateRp: null, benefitEstimate: null, bigPlanFlow: null,
        bigPlanMilestones: null, bigPlanBudgetRp: null, updatedAt: stamp(), updatedBy: actor.userId,
      };
      result.programDoc = { ...current, ...input, updatedAt: stamp(), updatedBy: actor.userId };
      save();
      return { status: "ok", programDoc: result.programDoc };
    },
    async board(id) {
      const failure = await unavailable<T.BoardResponse>();
      if (failure) return failure;
      const idea = find(id);
      return idea
        ? { status: "ok", sprints: idea.sprints, backlog: idea.backlog, tasks: idea.tasks, risks: idea.risks }
        : { status: "not_found" };
    },
    async addSprint(id, input) {
      const failure = await unavailable<{ sprint: T.Sprint }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (!input.name.trim()) return invalid("name", "Nama sprint wajib diisi");
      if (!validDate(input.startsOn)) return invalid("startsOn", "Tanggal mulai tidak valid");
      if (!validDate(input.endsOn)) return invalid("endsOn", "Tanggal selesai tidak valid");
      if (!input.goal.trim()) return invalid("goal", "Tujuan sprint wajib diisi");
      const sprint: T.Sprint = { id: nextId("sprint"), ...input };
      result.sprints.push(sprint); save();
      return { status: "ok", sprint };
    },
    async addBacklog(id, input) {
      const failure = await unavailable<{ backlogItem: T.BacklogItem }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (!input.title.trim()) return invalid("title", "Judul backlog wajib diisi");
      if (!Number.isInteger(input.position) || input.position < 0)
        return invalid("position", "Posisi harus bilangan bulat non-negatif");
      if (input.sprintId && !result.sprints.some((sprint) => sprint.id === input.sprintId))
        return invalid("sprintId", "Sprint tidak ada di ide ini");
      const backlogItem: T.BacklogItem = {
        id: nextId("backlog"), title: input.title.trim(), description: input.description?.trim() || null,
        sprintId: input.sprintId ?? null, position: input.position, status: input.status,
      };
      result.backlog.push(backlogItem); save();
      return { status: "ok", backlogItem };
    },
    async addTask(id, input) {
      const failure = await unavailable<{ task: T.Task }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (!input.title.trim()) return invalid("title", "Judul tugas wajib diisi");
      if (input.dueOn && !validDate(input.dueOn)) return invalid("dueOn", "Tanggal tenggat tidak valid");
      if (input.backlogItemId && !result.backlog.some((item) => item.id === input.backlogItemId))
        return invalid("backlogItemId", "Backlog tidak ada di ide ini");
      if (!isMemberId(input.picUserId ?? null)) return invalid("", "Anggota tidak ditemukan");
      const task: T.Task = {
        id: nextId("tugas"), title: input.title.trim(), backlogItemId: input.backlogItemId ?? null,
        picUserId: input.picUserId ?? null, dueOn: input.dueOn ?? null, status: input.status,
      };
      result.tasks.push(task); save();
      return { status: "ok", task };
    },
    async addRisk(id, input) {
      const failure = await unavailable<{ risk: T.Risk }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (!input.description.trim()) return invalid("description", "Deskripsi risiko wajib diisi");
      if (!input.mitigation.trim()) return invalid("mitigation", "Mitigasi wajib diisi");
      const risk: T.Risk = { id: nextId("risiko"), ...input };
      result.risks.push(risk); save();
      return { status: "ok", risk };
    },
    async updateBacklog(id, itemId, input) {
      const failure = await unavailable<{ backlogItem: T.BacklogItem }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (noneChanged(input)) return invalid("", "tidak ada perubahan");
      const target = result.backlog.find((item) => item.id === itemId);
      if (!target) return { status: "not_found" };
      if (input.title !== undefined) {
        if (!input.title.trim()) return invalid("title", "Judul backlog wajib diisi");
        target.title = input.title.trim();
      }
      if (input.description !== undefined) target.description = input.description?.trim() || null;
      if (input.sprintId !== undefined) {
        if (input.sprintId && !result.sprints.some((sprint) => sprint.id === input.sprintId))
          return invalid("sprintId", "Sprint tidak ada di ide ini");
        target.sprintId = input.sprintId ?? null;
      }
      if (input.position !== undefined) {
        if (!Number.isInteger(input.position) || input.position < 0)
          return invalid("position", "Posisi harus bilangan bulat non-negatif");
        target.position = input.position;
      }
      if (input.status !== undefined) {
        const validStatuses: T.BacklogStatus[] = ["backlog", "sprint", "selesai"];
        if (!validStatuses.includes(input.status)) return invalid("status", "Status tidak valid");
        target.status = input.status;
      }
      save();
      return { status: "ok", backlogItem: target };
    },
    async updateTask(id, taskId, input) {
      const failure = await unavailable<{ task: T.Task }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (noneChanged(input)) return invalid("", "tidak ada perubahan");
      const target = result.tasks.find((task) => task.id === taskId);
      if (!target) return { status: "not_found" };
      if (input.title !== undefined) {
        if (!input.title.trim()) return invalid("title", "Judul tugas wajib diisi");
        target.title = input.title.trim();
      }
      if (input.backlogItemId !== undefined) {
        if (input.backlogItemId && !result.backlog.some((item) => item.id === input.backlogItemId))
          return invalid("backlogItemId", "Backlog tidak ada di ide ini");
        target.backlogItemId = input.backlogItemId ?? null;
      }
      if (input.picUserId !== undefined) {
        if (!isMemberId(input.picUserId)) return invalid("", "Anggota tidak ditemukan");
        target.picUserId = input.picUserId ?? null;
      }
      if (input.dueOn !== undefined) {
        if (input.dueOn && !validDate(input.dueOn)) return invalid("dueOn", "Tanggal tenggat tidak valid");
        target.dueOn = input.dueOn ?? null;
      }
      if (input.status !== undefined) {
        const validStatuses: T.TaskStatus[] = ["belum", "jalan", "selesai"];
        if (!validStatuses.includes(input.status)) return invalid("status", "Status tidak valid");
        target.status = input.status;
      }
      save();
      return { status: "ok", task: target };
    },
    async addScopeChange(id, input) {
      const failure = await unavailable<{ scopeChange: T.ScopeChange }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (!input.proposal.trim()) return invalid("proposal", "Usulan perubahan wajib diisi");
      if (!input.reason.trim()) return invalid("reason", "Alasan wajib diisi");
      if (!Number.isSafeInteger(input.scheduleImpactDays))
        return invalid("scheduleImpactDays", "harus bilangan bulat");
      if (!Number.isSafeInteger(input.costImpactRp))
        return invalid("costImpactRp", "harus bilangan bulat");
      const scopeChange: T.ScopeChange = {
        id: nextId("usulan"),
        proposal: input.proposal.trim(),
        reason: input.reason.trim(),
        scheduleImpactDays: input.scheduleImpactDays,
        costImpactRp: input.costImpactRp,
        status: "diajukan",
        decisionNote: null,
      };
      result.scopeChanges.push(scopeChange);
      save();
      return { status: "ok", scopeChange };
    },
    async decideScopeChange(id, changeId, input) {
      const failure = await unavailable<{ scopeChange: T.ScopeChange }>();
      if (failure) return failure;
      const idea = await writable(id);
      if (isErr(idea)) return idea;
      if (!assigned(idea, "atasan")) return denied();
      const validStages: T.Stage[] = ["perencanaan", "pelaksanaan", "pemantauan", "penutupan"];
      if (!validStages.includes(idea.currentStage)) return locked();
      const change = idea.scopeChanges.find((c) => c.id === changeId);
      if (!change) return { status: "not_found" };
      if (change.status !== "diajukan") return { status: "conflict" };
      const trimmedNote = input.note?.trim() || "";
      if (!input.approve && !trimmedNote) return invalid("note", "Alasan penolakan wajib diisi");
      change.status = input.approve ? "disetujui" : "ditolak";
      change.decisionNote = trimmedNote || null;
      save();
      return { status: "ok", scopeChange: change };
    },
    async monitoring(id) {
      const failure = await unavailable<T.MonitoringResponse>();
      if (failure) return failure;
      const idea = find(id);
      if (!idea) return { status: "not_found" };
      const view = rag(idea);
      const plannedRp = idea.costEntries.filter((x) => x.kind === "rencana").reduce((n, x) => n + x.amountRp, 0);
      const actualRp = idea.costEntries.filter((x) => x.kind === "realisasi").reduce((n, x) => n + x.amountRp, 0);
      return {
        status: "ok", plannedRp, actualRp, costPct: view.costPct, lateDays: view.lateDays,
        rag: view, costEntries: idea.costEntries, weeklyReports: idea.weeklyReports,
      };
    },
    async scopeChanges(id) {
      const failure = await unavailable<{ scopeChanges: T.ScopeChange[] }>();
      if (failure) return failure;
      const idea = find(id);
      if (!idea) return { status: "not_found" };
      return { status: "ok", scopeChanges: [...(idea.scopeChanges ?? [])].reverse() };
    },
    async addWeeklyReport(id, input) {
      const failure = await unavailable<{ weeklyReport: T.WeeklyReport }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (!validDate(input.weekStart)) return invalid("weekStart", "format tanggal YYYY-MM-DD");
      if (new Date(`${input.weekStart}T00:00:00Z`).getUTCDay() !== 1) return invalid("weekStart", "harus hari Senin");
      if (!input.done.trim()) return invalid("done", "Yang selesai wajib diisi");
      if (!input.next.trim()) return invalid("next", "Rencana berikutnya wajib diisi");
      if (result.weeklyReports.some((entry) => entry.weekStart === input.weekStart))
        return { status: "conflict" };
      const weeklyReport: T.WeeklyReport = {
        id: nextId("laporan"),
        weekStart: input.weekStart,
        done: input.done.trim(),
        next: input.next.trim(),
        blockers: input.blockers?.trim() ?? "",
        demoable: input.demoable?.trim() ?? "",
      };
      result.weeklyReports.push(weeklyReport); save();
      return { status: "ok", weeklyReport };
    },
    async addCostEntry(id, input) {
      const failure = await unavailable<{ costEntry: T.CostEntry }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (!Number.isInteger(input.amountRp) || input.amountRp < 0)
        return invalid("amountRp", "Jumlah rupiah harus bilangan bulat non-negatif");
      if (!validDate(input.period)) return invalid("period", "format tanggal YYYY-MM-DD");
      const costEntry: T.CostEntry = {
        id: nextId("biaya"), kind: input.kind, amountRp: input.amountRp,
        period: input.period, note: input.note?.trim() || null,
      };
      result.costEntries.push(costEntry); save();
      return { status: "ok", costEntry };
    },
    async setRagOverride(id, input) {
      const failure = await unavailable<{ rag: T.RagView }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      if (input.color && !input.reason.trim()) return invalid("reason", "Alasan override wajib diisi");
      result.ragOverride = input.color;
      result.ragOverrideReason = input.color ? input.reason.trim() : null;
      save();
      return { status: "ok", rag: rag(result) };
    },
    async escalations(id) {
      const failure = await unavailable<{ escalations: T.Escalation[] }>();
      if (failure) return failure;
      const idea = find(id);
      return idea ? { status: "ok", escalations: idea.escalations } : { status: "not_found" };
    },
    async createEscalation(id, input) {
      const failure = await unavailable<{ escalation: T.Escalation }>();
      if (failure) return failure;
      const result = await executionWrite(id);
      if (isErr(result)) return result;
      const question = input.question.trim();
      if (!question) return invalid("question", "wajib diisi");
      const edge = edges.find((entry) => entry.from === result.currentStage && entry.decision === "escalate");
      if (!edge) return { status: "illegal_transition", allowed: allowed(result) };
      const timestamp = stamp();
      result.transitions.push({
        id: nextId("transisi"),
        ideaId: result.id,
        fromStage: result.currentStage,
        toStage: result.currentStage,
        decision: "escalate",
        deciderId: actor.userId,
        deciderRole: "pm",
        reason: question,
        criteriaSnapshot: { result: null, configVersion: 1 },
        createdAt: timestamp,
      });
      const escalation: T.Escalation = {
        id: nextId("eskalasi"),
        ideaId: result.id,
        question,
        requestedBy: actor.userId,
        assigneeId: result.atasanId,
        status: "terbuka",
        decision: null,
        decidedAt: null,
        createdAt: timestamp,
      };
      result.escalations.push(escalation);
      result.updatedAt = timestamp;
      save();
      return { status: "ok", escalation };
    },
    async decideEscalation(id, escalationId, input) {
      const failure = await unavailable<{ escalation: T.Escalation }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (!assigned(result, "atasan")) return denied();
      if (!EXECUTION.includes(result.currentStage)) return locked();
      if (!input.decision.trim()) return invalid("decision", "Keputusan wajib diisi");
      const escalation = result.escalations.find((entry) => entry.id === escalationId);
      if (!escalation) return { status: "not_found" };
      if (escalation.status !== "terbuka") return { status: "conflict" };
      if (actor.userId !== escalation.assigneeId) return denied();
      escalation.status = "diputus";
      escalation.decision = input.decision.trim();
      escalation.decidedAt = stamp();
      save();
      return { status: "ok", escalation };
    },
    async closing(id) {
      const failure = await unavailable<{ closing: T.Closing }>();
      if (failure) return failure;
      const idea = find(id);
      return idea ? { status: "ok", closing: idea.closing } : { status: "not_found" };
    },
    async saveClosing(id, input) {
      const failure = await unavailable<{ closing: T.Closing }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (!assigned(result, "pm")) return denied();
      if (result.currentStage !== "penutupan") return locked();
      if (result.closing.signedOffBy) return { status: "conflict" };
      if (input.mentoringPicId != null && !isMemberId(input.mentoringPicId))
        return invalid("", "Anggota tidak ditemukan");
      result.closing = {
        ...result.closing,
        ...input,
        mentoringPicId: input.mentoringPicId ?? result.closing.mentoringPicId ?? result.pmId,
        preparedBy: actor.userId,
      };
      save();
      return { status: "ok", closing: result.closing };
    },
    async signOff(id) {
      const failure = await unavailable<{ closing: T.Closing }>();
      if (failure) return failure;
      const result = await writable(id);
      if (isErr(result)) return result;
      if (!assigned(result, "atasan")) return denied();
      if (result.currentStage !== "penutupan") return locked();
      if (result.closing.signedOffBy || !result.closing.preparedBy) return { status: "conflict" };
      const required = criteria.closing_signed.filter((key) => key !== "closing.signed_off_by");
      const missing = required.filter((key) => !present(facts(result)[key]));
      if (missing.length) return { status: "criteria_unmet", missing };
      result.closing.signedOffBy = actor.userId;
      result.closing.signedOffAt = stamp();
      save();
      return { status: "ok", closing: result.closing };
    },
    // Ditambahkan 29 Des 2026; perilakunya diuji lewat demo-api dan rute server, bukan tiruan ini.
    updateSprint: async () => ({ status: "error" }),
    updateRisk: async () => ({ status: "error" }),
    updateWeeklyReport: async () => ({ status: "error" }),
    deleteSprint: async () => ({ status: "error" }),
    deleteBacklog: async () => ({ status: "error" }),
    deleteTask: async () => ({ status: "error" }),
    deleteRisk: async () => ({ status: "error" }),
    deleteCostEntry: async () => ({ status: "error" }),
    listNotulen: async () => ({ status: "error" }),
    getNotulen: async () => ({ status: "error" }),
    addNotulen: async () => ({ status: "error" }),
    deleteNotulen: async () => ({ status: "error" }),
    listFollowUps: async () => ({ status: "error" }),
    addFollowUp: async () => ({ status: "error" }),
    updateFollowUp: async () => ({ status: "error" }),
    myWork: async () => ({ status: "error" }),
    stopIdea: async () => ({ status: "error" }),
  };
}
