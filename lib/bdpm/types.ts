export type Role = "bd" | "pm" | "atasan";

export type Stage =
  | "wawancara"
  | "saring"
  | "validasi_scqa"
  | "keputusan"
  | "dokumen_kejelasan"
  | "perencanaan"
  | "pelaksanaan"
  | "pemantauan"
  | "penutupan"
  | "selesai"
  | "tidak_dilanjutkan";

export type IdeaStatus = "aktif" | "tidak_dilanjutkan" | "selesai";

export type Decision = "go" | "no_go" | "escalate" | "return" | "close";

export interface Actor {
  userId: string;
  email: string;
  displayName: string;
  roles: Role[];
}

export type CriteriaKey = "scqa_complete" | "t3_go" | "t4_go" | "closing_signed";

export interface CriterionConfig {
  fields: string[];
  guidance: string;
  deciderRole: Role;
}

export type ConfigCriteria = Record<CriteriaKey, CriterionConfig>;

export interface ConfigRag {
  hijau: { maxLateDays: number; maxCostPct: number };
  kuning: { maxLateDays: number; maxCostPct: number };
  openEscalationIsRed: boolean;
}

export interface ConfigApproval {
  scopeChange: { proposerRole: Role; approverRole: Role };
  budgetIncrease: { proposerRole: Role; approverRole: Role; alwaysNeedsApproval: boolean };
}

export interface ConfigClosing {
  preparerRole: Role;
  signerRole: Role;
  defaultMentoringPic: "assigned_pm";
}

export interface ConfigFeedback {
  template: string;
  requiredFields: string[];
}

export interface KpiDefinition {
  key: string;
  label: string;
  formula: string;
}

export interface ConfigKpi {
  bd: KpiDefinition[];
  pm: KpiDefinition[];
}

export interface BdpmConfig {
  version: number;
  criteria: ConfigCriteria;
  rag: ConfigRag;
  approval: ConfigApproval;
  closing: ConfigClosing;
  feedback: ConfigFeedback;
  kpi: ConfigKpi;
}

export interface CriteriaResult {
  key: CriteriaKey;
  ok: boolean;
  missing: string[];
  configVersion: number;
}

export interface CriteriaSnapshot {
  result: CriteriaResult | null;
  configVersion: number;
}

export type CriteriaFacts = Record<string, string | number | null>;

export interface StageContext {
  id: string;
  currentStage: Stage;
  status: IdeaStatus;
  bdId: string;
  pmId: string | null;
  atasanId: string;
}

export const STAGES: readonly Stage[] = [
  "wawancara", "saring", "validasi_scqa", "keputusan", "dokumen_kejelasan",
  "perencanaan", "pelaksanaan", "pemantauan", "penutupan", "selesai", "tidak_dilanjutkan",
];

export interface AllowedAction {
  decision: Decision;
  toStage: Stage;
  role: Role;
  needsReason: boolean;
  criteriaKey: CriteriaKey | null;
}

export interface TransitionInput {
  decision: Decision;
  toStage: Stage;
  reason?: string;
  resubmitCondition?: string;
  expectedFromStage: Stage;
}

export interface TransitionPlan {
  fromStage: Stage;
  toStage: Stage;
  decision: Decision;
  deciderRole: Role;
  reason: string | null;
  criteriaSnapshot: CriteriaSnapshot;
  newStatus: IdeaStatus;
  createsEscalation: boolean;
  createsRejectionNotice: boolean;
}

export type TransitionError = {
  kind: "illegal_transition" | "forbidden" | "reason_required" | "criteria_unmet" | "conflict";
  message?: string;
  allowed?: AllowedAction[];
  missing?: string[];
};

export type RiskStatus = "terbuka" | "baru" | "tertutup";

export type RiskImpact = "rendah" | "sedang" | "tinggi";

export type RagColor = "hijau" | "kuning" | "merah";

export type CostKind = "rencana" | "realisasi";

export type TaskStatus = "belum" | "jalan" | "selesai";

export type BacklogStatus = "backlog" | "sprint" | "selesai";

export type ApprovalStatus = "diajukan" | "disetujui" | "ditolak";

export type EscalationStatus = "terbuka" | "diputus";

export type RejectionChannel = "dicatat";

export interface Member {
  userId: string;
  email: string;
  displayName: string;
  roles: Role[];
}

export interface Proposer {
  id: string;
  name: string;
  contact: string;
  organization: string | null;
  notes: string | null;
}

export type ProjectKind = "produk_jualan" | "alat_internal" | "sistem" | "sop";
export type ProjectPriority = "tinggi" | "sedang" | "rendah";

/** Orang yang terlibat per divisi (cth. ADV: siapa, CS: siapa) — ditentukan sejak awal proyek. */
export interface WorkplanPerson {
  division: string;
  name: string;
}

/** Satu langkah alur kerja. Langkah dikerjakan berurutan: yang selesai selalu di depan. */
export interface WorkplanStep {
  id: string;
  title: string;
  done: boolean;
  doneOn: string | null;
}

/** Catatan update progres (pengganti daily): tanggal, isi, oleh siapa. */
export interface WorkplanUpdate {
  id: string;
  on: string;
  note: string;
  by: string;
  /** Rencana berikutnya dan kendala; mengisi agenda Weekly. */
  next?: string;
  blocker?: string;
}

/** Wawancara kejelasan ide: objektif, sumber, sudah ada yang berhasil, kebutuhan user. */
export interface WorkplanClarity {
  objective: string;
  source: string;
  provenElsewhere: string;
  userNeed: string;
}

/** Keputusan weekly per proyek (notulen): lanjut / hold / usul stop. */
export type WeeklyDecisionKind = "lanjut" | "hold" | "stop";

export interface WorkplanDecision {
  id: string;
  on: string;
  decision: WeeklyDecisionKind;
  note: string;
  by: string;
  /** Id usul stop yang dijawab atasan lewat keputusan ini. */
  answers?: string;
}

/** Notulensi satu meeting khusus proyek ini. */
export interface WorkplanMeeting {
  id: string;
  on: string;
  title: string;
  participants: string;
  notes: string;
  /** Keputusan / tindak lanjut dari meeting. */
  followUp: string;
  /** Jadwal meeting berikutnya (muncul di Kalender). */
  nextOn: string | null;
  by: string;
}

/** Serah terima: demo ke user, pantau 1–2 minggu, dipakai user, maintenance ke Data IT. */
export interface WorkplanHandover {
  demoToUserOn: string | null;
  usedByUser: boolean;
  maintenanceToDataIt: boolean;
  notes: string;
}

/**
 * Rencana kerja proyek (transkrip Corporate Development 17 Des 2026).
 * Disimpan utuh sebagai satu objek supaya nanti cukup satu kolom jsonb di database asli.
 */
export interface ProjectWorkplan {
  ideaSource: string;
  ideaReceivedBy: string;
  clarity: WorkplanClarity;
  objectiveStatement: string;
  budgetRp: number | null;
  people: WorkplanPerson[];
  steps: WorkplanStep[];
  updates: WorkplanUpdate[];
  repoUrl: string;
  holdReason: string;
  holdDecidedBy: string;
  holdSince: string | null;
  parentIdeaId: string | null;
  handover: WorkplanHandover;
  decisions: WorkplanDecision[];
  meetings: WorkplanMeeting[];
}

/** Field objective proyek (transkrip Corporate Development). Opsional: API asli belum tentu mengisinya. */
export interface ProjectObjective {
  workplan?: ProjectWorkplan | null;
  projectKind?: ProjectKind | null;
  startsOn?: string | null;
  targetOn?: string | null;
  involvedDivisions?: string[];
  recipientUser?: string | null;
  priority?: ProjectPriority | null;
  onHold?: boolean;
  progressPct?: number | null;
  picName?: string | null;
}

export interface IdeaSummary extends ProjectObjective {
  id: string;
  title: string;
  proposerName: string;
  currentStage: Stage;
  status: IdeaStatus;
  bdId: string;
  pmId: string | null;
  atasanId: string;
  rag: RagColor | null;
  updatedAt: string;
  createdAt: string;
}

export interface IdeaDetail extends IdeaSummary {
  summary: string;
  proposer: Proposer;
  interviews: Interview[];
  scqa: Scqa | null;
  programDoc: ProgramDoc | null;
  latestTransition: StageTransition | null;
  allowedActions: AllowedAction[];
  ragView: RagView | null;
  rejectionNotice: RejectionNotice | null;
}

export interface Interview {
  id: string;
  heldOn: string;
  interviewerId: string;
  notes: string;
  createdAt: string;
}

export interface Scqa {
  situation: string;
  complication: string;
  question: string;
  answer: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ProgramDoc {
  problem: string | null;
  goal: string | null;
  targetMetrics: string | null;
  scopeIn: string | null;
  scopeOut: string | null;
  costEstimateRp: number | null;
  benefitEstimate: string | null;
  bigPlanFlow: string | null;
  bigPlanMilestones: string | null;
  bigPlanBudgetRp: number | null;
  updatedAt: string;
  updatedBy: string;
}

export interface StageTransition {
  id: string;
  ideaId: string;
  fromStage: Stage;
  toStage: Stage;
  decision: Decision;
  deciderId: string;
  deciderRole: Role;
  reason: string | null;
  criteriaSnapshot: CriteriaSnapshot;
  createdAt: string;
}

export interface Sprint {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  goal: string;
}

export interface BacklogItem {
  id: string;
  title: string;
  description: string | null;
  sprintId: string | null;
  position: number;
  status: BacklogStatus;
}

export interface Task {
  id: string;
  title: string;
  backlogItemId: string | null;
  picUserId: string | null;
  dueOn: string | null;
  status: TaskStatus;
}

export interface Risk {
  id: string;
  description: string;
  impact: RiskImpact;
  mitigation: string;
  status: RiskStatus;
}

export interface WeeklyReport {
  id: string;
  weekStart: string;
  done: string;
  next: string;
  blockers: string;
  demoable: string;
}

export interface CostEntry {
  id: string;
  kind: CostKind;
  amountRp: number;
  period: string;
  note: string | null;
}

export interface ScopeChange {
  id: string;
  proposal: string;
  reason: string;
  scheduleImpactDays: number;
  costImpactRp: number;
  status: ApprovalStatus;
  decisionNote: string | null;
}

export interface Escalation {
  id: string;
  ideaId: string;
  question: string;
  requestedBy: string;
  assigneeId: string;
  status: EscalationStatus;
  decision: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface RagView {
  computed: RagColor;
  override: RagColor | null;
  overrideReason: string | null;
  effective: RagColor;
  lateDays: number;
  costPct: number | null;
  reasons: string[];
}

export interface Closing {
  handoverNotes: string | null;
  finalTestResult: string | null;
  targetVsActual: string | null;
  lessons: string | null;
  mentoringPlan: string | null;
  mentoringPicId: string | null;
  preparedBy: string | null;
  signedOffBy: string | null;
  signedOffAt: string | null;
}

export interface RejectionNotice {
  id: string;
  ideaId: string;
  recipientName: string;
  recipientContact: string;
  body: string;
  channel: RejectionChannel;
  createdAt: string;
}

export interface MonthlyCost {
  month: string;
  plannedRp: number;
  actualRp: number;
}

export interface DashboardResponse {
  byStage: Record<Stage, number>;
  byStatus: Record<IdeaStatus, number>;
  byRag: Record<RagColor, number>;
  monthlyCost: MonthlyCost[];
  ideas: IdeaSummary[];
  /** Laporan weekly terakhir per proyek. Opsional: diisi mode demo; API asli belum tentu mengisinya. */
  weekly?: { ideaId: string; report: WeeklyReport }[];
  /** Eskalasi terbuka lintas proyek. Opsional, sama seperti weekly. */
  openEscalations?: Escalation[];
}

export interface BoardResponse {
  sprints: Sprint[];
  backlog: BacklogItem[];
  tasks: Task[];
  risks: Risk[];
}

export interface MonitoringResponse {
  plannedRp: number;
  actualRp: number;
  costPct: number | null;
  lateDays: number;
  rag: RagView;
  costEntries: CostEntry[];
  weeklyReports: WeeklyReport[];
}

export type ApiOk<T> = { status: "ok" } & T;

export type ApiError =
  | { status: "unauthorized" }
  | { status: "forbidden"; reason?: string }
  | { status: "invalid"; issues: { path: string; message: string }[] }
  | { status: "not_found" }
  | { status: "conflict"; currentStage?: Stage; /** penjelasan siap tampil */ detail?: string }
  | { status: "illegal_transition"; allowed: AllowedAction[] }
  | { status: "criteria_unmet"; missing: string[] }
  | { status: "unavailable"; /** hanya transkrip: "limit" = jatah harian habis, "off" = mesin belum dipasang */ reason?: "limit" | "off" }
  | { status: "error" };

export interface CreateIdeaInput extends ProjectObjective {
  title: string;
  summary: string;
  proposer: { id: string } | { name: string; contact: string; organization?: string; notes?: string };
  atasanId?: string;
}

export interface UpdateIdeaInput extends ProjectObjective {
  title?: string;
  summary?: string;
  pmId?: string | null;
  atasanId?: string;
  /** `updatedAt` saat data dibaca; server menolak bila datanya sudah berubah sejak itu. */
  expectedUpdatedAt?: string;
}

export interface InterviewInput {
  heldOn: string;
  notes: string;
  interviewerId?: string;
}

export interface ScqaInput {
  situation?: string;
  complication?: string;
  question?: string;
  answer?: string;
}

export interface ProgramDocInput {
  problem?: string;
  goal?: string;
  targetMetrics?: string;
  scopeIn?: string;
  scopeOut?: string;
  costEstimateRp?: number | null;
  benefitEstimate?: string;
  bigPlanFlow?: string;
  bigPlanMilestones?: string;
  bigPlanBudgetRp?: number | null;
}

export interface SprintInput {
  name: string;
  startsOn: string;
  endsOn: string;
  goal: string;
}

export interface BacklogInput {
  title: string;
  description?: string;
  sprintId?: string | null;
  position: number;
  status: BacklogStatus;
}

export interface TaskInput {
  title: string;
  backlogItemId?: string | null;
  picUserId?: string | null;
  dueOn?: string | null;
  status: TaskStatus;
}

export interface RiskInput {
  description: string;
  impact: RiskImpact;
  mitigation: string;
  status: RiskStatus;
}

export interface WeeklyReportInput {
  weekStart: string;
  done: string;
  next: string;
  blockers?: string;
  demoable?: string;
}

export interface CostEntryInput {
  kind: CostKind;
  amountRp: number;
  period: string;
  note?: string;
}

export interface RagOverrideInput {
  color: RagColor | null;
  reason: string;
}

export interface ScopeChangeInput {
  proposal: string;
  reason: string;
  scheduleImpactDays: number;
  costImpactRp: number;
}

export interface ScopeDecisionInput {
  approve: boolean;
  note?: string;
}

export interface EscalationInput {
  question: string;
}

export interface EscalationDecisionInput {
  decision: string;
}

export interface ClosingInput {
  handoverNotes?: string;
  finalTestResult?: string;
  targetVsActual?: string;
  lessons?: string;
  mentoringPlan?: string;
  mentoringPicId?: string | null;
}

/** Notulen rapat weekly di arsip tim (tanpa isi, supaya daftarnya ringan). */
export interface NotulenItem {
  id: string;
  meetingOn: string;
  createdBy: string;
  createdAt: string;
}

export interface NotulenFull extends NotulenItem {
  markdown: string;
}

export interface NotulenInput {
  meetingOn: string;
  markdown: string;
}

export type FollowUpStatus = "terbuka" | "selesai" | "batal";

/** Tindak lanjut rapat: satu tugas, satu orang, satu tenggat. */
export interface FollowUp {
  id: string;
  /** Proyek terkait; null = tugas umum divisi. */
  ideaId: string | null;
  meetingOn: string;
  title: string;
  ownerId: string;
  dueOn: string;
  status: FollowUpStatus;
  doneOn: string | null;
  createdBy: string;
  createdAt: string;
}

export interface FollowUpInput {
  ideaId?: string | null;
  meetingOn: string;
  title: string;
  ownerId: string;
  dueOn: string;
}

export interface FollowUpPatch {
  title?: string;
  ownerId?: string;
  dueOn?: string;
  status?: FollowUpStatus;
}

/** Yang menunggu pengguna ini di luar data dashboard. */
export interface MyWorkResponse {
  tasks: (Task & { ideaId: string })[];
  scopeChanges: (ScopeChange & { ideaId: string })[];
}
