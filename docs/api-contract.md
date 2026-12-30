# BD/PM Tracker API & Type Contract (phase 1)

## 1. Header
- Job: `redigma-bdpm-tracker-rev1`
- Phase: `1`
- Status: `IN REVIEW` (PR1 scaffold + schema + machine, PR2 routes; pushed, not merged, migration not applied)
- Repo: `REDIGMA-Team/redigma-bdpm-tracker` (private, standalone Next.js app; plan change by IT Leader 2026-12-02 13:32 WIB). Super App v2 repo is no longer the target.
- Base: `main` (README-only initial commit `86178f7`)
- Branches: PR1 `api/redigma-bdpm-tracker-rev1` (PR #1), PR2 `api/redigma-bdpm-tracker-rev1-routes` (stacked on PR1; FE stacks `fe/redigma-bdpm-tracker-rev1-*` on PR2)
- Date: `2026-12-02 WIB`

## 2. Conventions
- **API Runtime**: Next.js 16 App Router route handlers under `app/api/bdpm/...` (repo root) (`export const runtime = "nodejs"; export const dynamic = "force-dynamic";`). Client pages use standard `fetch`.
- **Envelope**: All responses return `{ status: "ok", ...payload }` on success.
- **Error Codes**:
  - `401 unauthorized`
  - `403 forbidden`
  - `400 invalid` (includes `issues: { path: string; message: string }[]`)
  - `404 not_found`
  - `409 conflict` (includes stale stage conflicts or duplicate reports, with `currentStage`)
  - `422 illegal_transition` (includes `allowed: AllowedAction[]`)
  - `422 criteria_unmet` (includes `missing: string[]`)
  - `503 unavailable`
  - `500 error`
- **Validation**: Hand-written parsers in `lib/bdpm/validate.ts` throwing `BdpmInputError` resulting in `400 invalid`.
- **Auth**: Existing Supabase auth of project `jccxekakcysnuwfybdle` (email + password; the `/login` page with `signInWithPassword` is Frontend's). Cookie session via `requireApiSession()` (`lib/auth/require-api-session.ts`, no session -> `401`). `requireBdpmActor()` reads `bdpm.members` + `bdpm.member_roles` only. **No ops fallback, no `ops.*` dependency**: a signed-in non-member gets `403 forbidden`; a member with no roles is read-only (GET only). Page requests without a session are redirected by `proxy.ts` to `/login?next=<path>`; `/api/*` and `/login` pass through the proxy.
- **Data Access**: User session client (`lib/supabase/server.ts` `createServerClient`, publishable key + cookie). RLS strictly enforces data access rules. Service role is never used.
- **Formats**: JSON keys in `camelCase`. Money stored as integer rupiah (DB bigint), returned as JSON number. Dates in `YYYY-MM-DD` (WIB calendar), including cost entry `period` (DB `date`). Timestamps in ISO 8601 with offset. IDs as UUID strings.

## 3. Enums & Stage List
- **Role**: `"bd"` | `"pm"` | `"atasan"`
- **Stage (ordered)**: `"wawancara"` | `"saring"` | `"validasi_scqa"` | `"keputusan"` | `"dokumen_kejelasan"` | `"perencanaan"` | `"pelaksanaan"` | `"pemantauan"` | `"penutupan"` | `"selesai"` | `"tidak_dilanjutkan"`
- **Gate Labels**:
  - `T1`: wawancara exit
  - `T2`: saring exit
  - `T3`: keputusan exit
  - `T4`: dokumen_kejelasan exit
- **IdeaStatus**: `"aktif"` | `"tidak_dilanjutkan"` | `"selesai"`
- **Decision**: `"go"` | `"no_go"` | `"escalate"` | `"return"` | `"close"`
- **RiskStatus**: `"terbuka"` | `"baru"` | `"tertutup"`
- **RiskImpact**: `"rendah"` | `"sedang"` | `"tinggi"`
- **RagColor**: `"hijau"` | `"kuning"` | `"merah"`
- **CostKind**: `"rencana"` | `"realisasi"`
- **TaskStatus**: `"belum"` | `"jalan"` | `"selesai"`
- **BacklogStatus**: `"backlog"` | `"sprint"` | `"selesai"`
- **ApprovalStatus**: `"diajukan"` | `"disetujui"` | `"ditolak"`
- **EscalationStatus**: `"terbuka"` | `"diputus"`
- **RejectionChannel**: `"dicatat"`

## 4. Stage Machine & Pure Functions
### Edge Table
- `wawancara` + `go` -> `saring` (Role: `bd`, Gate: `T1`)
- `wawancara` + `no_go` -> `tidak_dilanjutkan` (Role: `bd`, Reason required, Gate: `T1`)
- `saring` + `go` -> `validasi_scqa` (Role: `bd`, Gate: `T2`)
- `saring` + `no_go` -> `tidak_dilanjutkan` (Role: `bd`, Reason required, Gate: `T2`)
- `validasi_scqa` + `go` -> `keputusan` (Role: `bd`, Criteria: `scqa_complete`)
- `validasi_scqa` + `no_go` -> `tidak_dilanjutkan` (Role: `bd`, Reason required)
- `keputusan` + `go` -> `dokumen_kejelasan` (Role: `atasan`, Criteria config: `t3_go`, Gate: `T3`)
- `keputusan` + `no_go` -> `tidak_dilanjutkan` (Role: `atasan`, Reason required, Gate: `T3`)
- `keputusan` + `return` -> `validasi_scqa` (Role: `atasan`, Reason required)
- `dokumen_kejelasan` + `go` -> `perencanaan` (Role: `config_criteria.t4_go.deciderRole`, seeded `bd`, Criteria config: `t4_go`, Gate: `T4`)
- `dokumen_kejelasan` + `return` -> `keputusan` (Role: `config_criteria.t4_go.deciderRole`, seeded `bd`, Reason required)
- `perencanaan` + `go` -> `pelaksanaan` (Role: `pm`)
- `pelaksanaan` + `go` -> `pemantauan` (Role: `pm`)
- `pemantauan` + `return` -> `pelaksanaan` (Role: `pm`, Reason required)
- `pelaksanaan`/`pemantauan` + `escalate` -> same stage (`from = to`) (Role: `pm`, Reason required, creates escalation row assigned to `idea.atasanId`)
- `pemantauan` + `close` -> `penutupan` (Role: `pm`)
- `penutupan` + `return` -> `pemantauan` (Role: `atasan`, Reason required)
- `penutupan` + `close` -> `selesai` (Role: `atasan`, Criteria: `closing_signed`)
- Terminal stages (`selesai`, `tidak_dilanjutkan`) have no outgoing edges.

### Rules & Signatures (`lib/bdpm/stage-machine.ts`)
- Decider must hold the required role. Assigned-person check for Phase 1: `bd` edges require actor = `idea.bdId`, `atasan` edges require actor = `idea.atasanId`, `pm` edges require actor = `idea.pmId`.
- Members without bdpm roles are read-only and cannot execute decisions. Non-members have no access (403).
- Gated edges (scqa_complete, t3_go, t4_go, closing_signed) take their decider role from `config_criteria.<key>.deciderRole` (IT Leader 2026-12-02). Seed: scqa_complete bd, t3_go atasan, t4_go bd, closing_signed atasan.
- DB RPC (PR1, built): `bdpm.apply_transition(p_idea_id uuid, p_decision text, p_to_stage text, p_expected_from text, p_reason text default null, p_resubmit text default null) returns jsonb {transition_id, rejection_notice_id, escalation_id, to_stage}`. Criteria are computed inside the DB from real rows (client cannot send criteria). SQLSTATE to HTTP mapping for PR2: `BD409` -> 409 conflict, `BD422` -> 422 illegal_transition, `BD403` and `42501` -> 403 forbidden, `BD400` -> 400 invalid (issue path = error detail if set, e.g. `atasanId` / `proposer` with message "tidak valid"; else path `reason` "wajib diisi"), `BD423` -> 422 criteria_unmet (missing = error detail split on comma), `P0002` -> 404 not_found.
- DB RPC (PR1 fix, built): `bdpm.create_idea(p_title text, p_summary text, p_atasan_id uuid, p_proposer_id uuid default null, p_proposer_name text default null, p_proposer_contact text default null, p_proposer_organization text default null, p_proposer_notes text default null) returns uuid`. Security invoker (RLS applies as caller, session client), one transaction: optional new proposer + idea, so a failure leaves no orphan proposer. Exactly one of `p_proposer_id` or new-proposer fields (else `BD400` detail `proposer`); `p_atasan_id` must hold role atasan (else `BD400` detail `atasanId`); `bd_id = auth.uid()`. Execute granted to `authenticated` only. POST /ideas uses it.
- `reason_required` from the pure machine maps to HTTP `400 invalid` with issue path `reason`. `forbidden` maps to 403, `conflict` to 409, `illegal_transition` and `criteria_unmet` to 422.
- Optimistic concurrency: requests carry `expectedFromStage`; mismatch returns `409 conflict`.
- `no_go` writes a `rejection_notices` row from `config_feedback` template, channel `"dicatat"`.
- Every transition appends one `stage_transitions` row with criteria snapshot.

#### Pure API Signatures
```ts
allowedActions(idea: StageContext, actor: Actor): AllowedAction[]
decide(idea: StageContext, actor: Actor, input: TransitionInput, criteria: CriteriaResult): TransitionPlan | TransitionError
evaluateCriteria(key: CriteriaKey, facts: CriteriaFacts, config: ConfigCriteria): CriteriaResult
```

## 5. Criteria & RAG Rules
### Criteria Definitions
- `scqa_complete`: `scqa.situation`, `complication`, `question`, `answer` must be non-empty.
- `t3_go`: `scqa` fields + `program_doc.target_metrics`, `scope_in`, `scope_out`, `cost_estimate_rp`, `benefit_estimate`. (Program doc draft is editable starting from `validasi_scqa`).
- `t4_go`: All program doc fields + `idea.pm_id`.
- `closing_signed`: `closing.handover_notes`, `final_test_result`, `target_vs_actual`, `lessons`, `mentoring_plan`, `mentoring_pic_id`, `prepared_by`, `signed_off_by`.

### RAG Computation (`lib/bdpm/rag.ts`)
- `lateDays = max(0, today - dueOn)` over tasks not marked `"selesai"`.
- `costPct = actual / planned * 100` (`null` if planned is `0`).
- Defaults:
  - `hijau`: `lateDays <= 7` and `costPct <= 100`
  - `kuning`: `lateDays` between `8-14` or `costPct > 100` and `<= 110`
  - `merah`: `lateDays > 14` or `costPct > 110` or `openEscalations > 0`
- Worst color takes precedence. PM overrides are stored in `rag_states`.

## 6. Route Table
All routes are prefixed with `/api/bdpm` and require BD/PM tracker membership.

| Method | Path | Role | Body Type | Response Type | Notes |
|---|---|---|---|---|---|
| GET | `/me` | Member | - | `{ actor: Actor }` | Current session actor profile |
| GET | `/members` | Member | Query string `?role=bd\|pm\|atasan` (optional) | `{ members: Member[] }` | List of tracker members. `?role=atasan` = atasan candidates for the intake `atasanId` select. Unknown role -> 400 path `role` |
| GET | `/config` | Member | - | `{ config: BdpmConfig }` | Read-only configuration |
| GET | `/dashboard` | Member | - | `DashboardResponse` | Aggregated pipeline metrics + `monthlyCost` |
| GET | `/proposers` | Member | Query string `?q=` | `{ proposers: Proposer[] }` | Search idea proposers |
| GET | `/ideas` | Member | Query string `?stage=&status=` | `{ ideas: IdeaSummary[] }` | List or filter ideas |
| POST | `/ideas` | `bd` | `CreateIdeaInput` | `{ idea: IdeaDetail }` | Create new idea in `wawancara` |
| GET | `/ideas/[id]` | Member | - | `{ idea: IdeaDetail }` | Detailed view of an idea |
| PATCH | `/ideas/[id]` | `bd` or `atasan` | `UpdateIdeaInput` | `{ idea: IdeaDetail }` | Update metadata / assign PM |
| GET | `/ideas/[id]/transitions` | Member | - | `{ transitions: StageTransition[] }` | Audit trail of stage changes |
| POST | `/ideas/[id]/transitions` | Edge role | `TransitionInput` | `{ idea, transition, rejectionNotice?, escalation? }` | Execute stage transition |
| POST | `/ideas/[id]/interviews` | `bd` | `InterviewInput` | `{ interview: Interview }` | Record interview notes |
| PATCH | `/ideas/[id]/interviews/[interviewId]` | `bd` | `InterviewInput` | `{ interview: Interview }` | Update interview notes |
| PUT | `/ideas/[id]/scqa` | `bd` | `ScqaInput` | `{ scqa: Scqa }` | Update SCQA framework |
| PUT | `/ideas/[id]/program-doc` | `bd` or `pm` | `ProgramDocInput` | `{ programDoc: ProgramDoc }` | Update program document draft |
| POST | `/ideas/[id]/sprints` | `pm` | `SprintInput` | `{ sprint: Sprint }` | Create sprint |
| PATCH | `/ideas/[id]/sprints/[sprintId]` | `pm` | `SprintInput` | `{ sprint: Sprint }` | Update sprint |
| DELETE | `/ideas/[id]/sprints/[sprintId]` | `pm` | - | `{ status: "ok" }` | Delete sprint |
| POST | `/ideas/[id]/backlog` | `pm` | `BacklogInput` | `{ backlogItem: BacklogItem }` | Create backlog item |
| PATCH | `/ideas/[id]/backlog/[itemId]` | `pm` | `BacklogInput` | `{ backlogItem: BacklogItem }` | Update backlog item |
| DELETE | `/ideas/[id]/backlog/[itemId]` | `pm` | - | `{ status: "ok" }` | Delete backlog item |
| POST | `/ideas/[id]/tasks` | `pm` | `TaskInput` | `{ task: Task }` | Create task |
| PATCH | `/ideas/[id]/tasks/[taskId]` | `pm` | `TaskInput` | `{ task: Task }` | Update task |
| DELETE | `/ideas/[id]/tasks/[taskId]` | `pm` | - | `{ status: "ok" }` | Delete task |
| POST | `/ideas/[id]/risks` | `pm` | `RiskInput` | `{ risk: Risk }` | Register risk item |
| PATCH | `/ideas/[id]/risks/[riskId]` | `pm` | `RiskInput` | `{ risk: Risk }` | Update risk item |
| DELETE | `/ideas/[id]/risks/[riskId]` | `pm` | - | `{ status: "ok" }` | Delete risk item |
| GET | `/ideas/[id]/board` | Member | - | Board aggregate payload | Sprints, backlog, tasks, risks |
| POST | `/ideas/[id]/weekly-reports` | `pm` | `WeeklyReportInput` | `{ weeklyReport: WeeklyReport }` | Create weekly progress report |
| PATCH | `/ideas/[id]/weekly-reports/[reportId]` | `pm` | `WeeklyReportInput` | `{ weeklyReport: WeeklyReport }` | Update weekly report |
| POST | `/ideas/[id]/cost-entries` | `pm` | `CostEntryInput` | `{ costEntry: CostEntry }` | Record cost entry |
| DELETE | `/ideas/[id]/cost-entries/[entryId]` | `pm` | - | `{ status: "ok" }` | Remove cost entry |
| GET | `/ideas/[id]/monitoring` | Member | - | Monitoring aggregate payload | Costs, reports, RAG scores |
| PUT | `/ideas/[id]/rag-override` | `pm` | `RagOverrideInput` | `{ rag: RagView }` | Override computed RAG status |
| GET | `/ideas/[id]/scope-changes` | Member | - | `{ scopeChanges: ScopeChange[] }` | List scope changes, newest first |
| POST | `/ideas/[id]/scope-changes` | `pm` | `ScopeChangeInput` | `{ scopeChange: ScopeChange }` | Propose scope or budget change |
| POST | `/ideas/[id]/scope-changes/[changeId]/decision` | `atasan` | `ScopeDecisionInput` | `{ scopeChange: ScopeChange }` | Approve or reject scope change |
| GET | `/ideas/[id]/escalations` | Member | - | `{ escalations: Escalation[] }` | List escalations |
| POST | `/ideas/[id]/escalations` | `pm` | `EscalationInput` | `{ escalation: Escalation }` | Raise escalation. Same as transition `escalate` (one RPC: audit row in transitions + escalation). Only at `pelaksanaan` / `pemantauan`, else 422 `illegal_transition` |
| POST | `/ideas/[id]/escalations/[escId]/decision` | `atasan` | `EscalationDecisionInput` | `{ escalation: Escalation }` | Decide on escalation |
| GET | `/ideas/[id]/closing` | Member | - | `{ closing: Closing }` | Get closing document |
| PUT | `/ideas/[id]/closing` | `pm` | `ClosingInput` | `{ closing: Closing }` | Prepare closing documentation |
| POST | `/ideas/[id]/closing/sign-off` | `atasan` | - | `{ closing: Closing }` | Sign off closing report |
| GET | `/ideas/[id]/rejection-notice` | Member | - | `{ rejectionNotice: RejectionNotice \| null }` | View rejection notice |

### Edit windows (enforced in route + RLS)
| Data | Write role | Allowed stages |
|---|---|---|
| interviews | bd (assigned) | wawancara, saring |
| scqa | bd (assigned) | validasi_scqa, keputusan |
| program-doc | bd (assigned), or pm once assigned | validasi_scqa, keputusan, dokumen_kejelasan |
| idea PATCH (title, summary, pmId, atasanId) | bd or atasan | any non-terminal |
| board (sprints, backlog, tasks, risks), weekly-reports, cost-entries, rag-override, scope-changes, escalations | pm (assigned); decisions by atasan | perencanaan, pelaksanaan, pemantauan, penutupan |
| closing PUT | pm (assigned) | penutupan |
| closing sign-off | atasan (assigned) | penutupan |

- Terminal ideas (`selesai`, `tidak_dilanjutkan`) are read-only: writes return `403 {status:"forbidden", reason:"read_only"}`.
- Outside the window: `403 {status:"forbidden", reason:"stage_locked"}`.
- `pmId` must be a member holding role `pm`; `atasanId` must hold `atasan`. Else `400 invalid`.
- bdpm members without roles: GET only. Non-members: 403 on every route.
- Data API: `bdpm` is listed in this repo's `supabase/config.toml` `[api].schemas` (list mirrors the Super App so nothing is dropped) and must be exposed on the live project by DevOps when the migration is applied. Never `supabase config push` / `db push` from this repo. `bdpm_private` is never exposed.

## 7. TypeScript Types (`types.ts`)
```ts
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

export interface Actor {
  userId: string;
  email: string;
  displayName: string;
  roles: Role[]; // [] = read-only member
}

export interface Proposer {
  id: string;
  name: string;
  contact: string;
  organization: string | null;
  notes: string | null;
}

export interface IdeaSummary {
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

/** Draft allowed: every field nullable until T3/T4 criteria check. PM source of truth = IdeaDetail.pmId. */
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
  blockers: string; // "" when none
  demoable: string; // "" when none; hasil yang bisa dilihat/dicoba
}

export interface CostEntry {
  id: string;
  kind: CostKind;
  amountRp: number;
  period: string; // YYYY-MM-DD (DB date)
  note: string | null;
}

export interface ScopeChange {
  id: string;
  proposal: string;
  reason: string;
  scheduleImpactDays: number; // signed: negative = schedule gets shorter
  costImpactRp: number; // signed: negative = saving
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

/** Draft allowed: text fields nullable until closing_signed check. */
export interface Closing {
  handoverNotes: string | null;
  finalTestResult: string | null;
  targetVsActual: string | null;
  lessons: string | null;
  mentoringPlan: string | null;
  mentoringPicId: string | null; // default = idea.pmId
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

export type CriteriaKey = "scqa_complete" | "t3_go" | "t4_go" | "closing_signed";

export interface CriterionConfig {
  fields: string[]; // e.g. "scqa.situation", "program_doc.target_metrics", "idea.pm_id"
  guidance: string;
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
  template: string; // "Terima kasih, ide belum dilanjutkan karena {alasan}. Bisa diajukan ulang setelah {syarat}."
  requiredFields: string[]; // ["reason"]
}

export interface KpiDefinition {
  key: string; // bd: ide_masuk | lolos_t1 | lolos_t3 | lama_sampai_t4; pm: tutup_tepat_waktu | tutup_sesuai_anggaran | jumlah_merah | ketepatan_laporan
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

/** Stored in stage_transitions.criteria_snapshot. result null for edges without criteria. */
export interface CriteriaSnapshot {
  result: CriteriaResult | null;
  configVersion: number;
}

/** Flat facts the pure evaluator checks, keyed like CriterionConfig.fields. Empty string or null = missing. */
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

export interface MonthlyCost {
  month: string; // YYYY-MM (WIB calendar month of cost_entries.period)
  plannedRp: number; // sum of cost_entries kind "rencana"
  actualRp: number; // sum of cost_entries kind "realisasi"
}

export interface DashboardResponse {
  byStage: Record<Stage, number>;
  byStatus: Record<IdeaStatus, number>;
  byRag: Record<RagColor, number>;
  monthlyCost: MonthlyCost[]; // oldest month first, all ideas visible to the caller (RLS)
  ideas: IdeaSummary[];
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
  | { status: "conflict"; currentStage?: Stage }
  | { status: "illegal_transition"; allowed: AllowedAction[] }
  | { status: "criteria_unmet"; missing: string[] }
  | { status: "unavailable" }
  | { status: "error" };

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

export interface CreateIdeaInput {
  title: string;
  summary: string;
  proposer: { id: string } | { name: string; contact: string; organization?: string; notes?: string };
  atasanId?: string;
}

export interface UpdateIdeaInput {
  title?: string;
  summary?: string;
  pmId?: string | null;
  atasanId?: string;
}

export interface InterviewInput {
  heldOn: string;
  notes: string;
  interviewerId?: string;
}

/** Partial save allowed; omitted field = unchanged. */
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
  costEstimateRp?: number;
  benefitEstimate?: string;
  bigPlanFlow?: string;
  bigPlanMilestones?: string;
  bigPlanBudgetRp?: number;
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
  weekStart: string; // YYYY-MM-DD, must be a Monday (else 400 path weekStart "harus hari Senin"; DB check too)
  done: string;
  next: string;
  blockers?: string; // optional, stored as "" when omitted
  demoable?: string; // optional, "" ok; hasil yang bisa dilihat/dicoba
}

export interface CostEntryInput {
  kind: CostKind;
  amountRp: number;
  period: string; // YYYY-MM-DD (DB date)
  note?: string;
}

export interface RagOverrideInput {
  color: RagColor | null;
  reason: string;
}

export interface ScopeChangeInput {
  proposal: string;
  reason: string;
  scheduleImpactDays: number; // signed integer, negative allowed
  costImpactRp: number; // signed integer, negative allowed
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

/** Partial save allowed. */
export interface ClosingInput {
  handoverNotes?: string;
  finalTestResult?: string;
  targetVsActual?: string;
  lessons?: string;
  mentoringPlan?: string;
  mentoringPicId?: string;
}
```

## 8. RLS & DB Objects Summary
- **Schema**: `bdpm`
- **DB integrity (review fixes 2026-12-02)**: trigger: `ideas.pm_id` must hold role `pm`, `atasan_id` role `atasan` (BD400 -> 400 path `pmId` / `atasanId`), also for direct REST writes. `scope_changes` / `escalations` updatable only on decision columns (column grants); decisions need an open row, the assigned atasan and the board window. Scope change insert must be `diajukan`. No direct escalation insert: only `bdpm.apply_transition`. Migration is re-runnable (`drop ... if exists`). anon and service_role have no access to `bdpm` / `bdpm_private`.
- **Private Schema**: `bdpm_private` (security definer helper functions: `is_member()`, `has_role(role)`, `can_read()` = `is_member()`). No `ops.*` reference anywhere (CI script fails if one appears).
- **RLS Policy**: Deny by default. Every table has RLS enabled with no anon grants. Select requires `is_member()` (via `can_read()`). Insert, update, and delete are governed by strict member role checks.
- **Config Tables**: `config_criteria`, `config_rag`, `config_approval`, `config_closing`, `config_feedback`, `config_kpi` are readable by members; write policies are omitted for phase 1.
- **Append-Only & Transition Protections**:
  - `stage_transitions`: Direct inserts blocked; inserted exclusively via RPC `bdpm.apply_transition(...)`. No update/delete policy, backed by a trigger raising an exception on update or delete attempts.
  - `rejection_notices`: Inserted exclusively via the transition RPC.
  - `ideas.current_stage` / `ideas.status`: Direct updates guarded by a trigger checking a transaction-local session flag set exclusively by the transition RPC.
- **View**: `bdpm.monthly_cost` (`security_invoker = true`, so RLS of `cost_entries` applies): per `to_char(period,'YYYY-MM')`, planned = sum `rencana`, actual = sum `realisasi`.
- **Config TOML**: `bdpm` added to Supabase API exposed schemas. Grants restricted strictly to `authenticated`.

## 9. Seed
- **Member seed moved out of the migration** (review 2026-12-02): DevOps runs `supabase/ops/seed-member.sql` after approval: `psql -v ON_ERROR_STOP=1 -v email=<auth email> -v name='<display name>' [-v roles=bd,pm,atasan] -f supabase/ops/seed-member.sql`. Fails on unknown auth user or bad role; idempotent. The block below is historical.
- **Config**: Seeded with default criteria, RAG thresholds, approval flows, closing roles, feedback templates, and KPI definitions at version `1`.
- **Member**: Riski Setiadi (`bd`, `pm`, `atasan`).
- **Auth Placeholder**: Migration uses email lookup guarded to no-op (raising a notice) if not found:
  ```sql
  -- TODO_RISKI_EMAIL: placeholder, to be filled by IT Leader. Do not guess.
  do $$
  declare v_uid uuid;
  begin
    select id into v_uid from auth.users where email = 'TODO_RISKI_EMAIL';
    if v_uid is null then
      raise notice 'bdpm seed: Riski account not found, member seed skipped';
      return;
    end if;
    insert into bdpm.members (user_id, email, display_name)
      values (v_uid, 'TODO_RISKI_EMAIL', 'Riski Setiadi') on conflict (user_id) do nothing;
    insert into bdpm.member_roles (user_id, role)
      values (v_uid, 'bd'), (v_uid, 'pm'), (v_uid, 'atasan') on conflict do nothing;
  end $$;
  ```
- **No project seed** (start empty, per cut).

## 10. Open Questions
1. Riski auth email / user id for app2 (Supabase jccxekakcysnuwfybdle). Not found: repo has none, /workspace docs only show riskisetiadi4826@gmail.com inside an ecourse text file (not proof of an app2 account), Supabase connector denies SQL on this project (permission error). Placeholder `TODO_RISKI_EMAIL` used.
2. Are program document fields required to be editable starting at `validasi_scqa` to satisfy T3 criteria before formal keputusan? (Assumed yes).
3. RESOLVED (IT Leader 2026-12-02): T4 (`dokumen_kejelasan` exit, go and return) decider = `bd`, read from `config_criteria.t4_go.deciderRole` (seed `bd`). Not hardcoded, not `atasan`.
4. RESOLVED (IT Leader 2026-12-02 13:32 WIB): no ops fallback. Members only; standalone app has no `ops.*` dependency.
5. Should we introduce Zod for validation, or retain hand-written validators in `lib/bdpm/validate.ts`? (Retaining hand-written parsers per brief).
6. Is recording `escalate` actions as a `stage_transitions` entry where `from = to` architecturally sound? (Assumed yes).
7. Should PRs be split into PR1 (migration + stage machine) and PR2 (API routes and views) given the file and line volume?
8. Do database unit tests running in CI require a stubbed Supabase auth schema environment?

## 11. PR2 deltas (route handlers, built locally 2026-12-02; items 1-11 APPROVED by IT Leader 2026-12-02 13:05 WIB)
1. Create endpoints (POST that make a row) return 201; everything else 200.
2. POST /ideas: atasanId optional only when caller holds atasan (defaults to caller). Else 400 issue atasanId "wajib diisi".
3. PATCH bodies are Partial<XInput> (at least one field, no defaults). Empty body -> 400 path "" "tidak ada perubahan".
4. GET /ideas/[id]/closing with no row returns an all-null Closing (not 404).
5. 422 illegal_transition: `allowed` computed server-side from allowedActions for the caller.
6. Extra 409 cases: duplicate weekly report week (23505); closing PUT after sign-off; sign-off with no closing or already signed; deciding a scope change not "diajukan"; deciding an escalation not "terbuka".
7. Escalation decision needs caller = assigned atasan of the idea AND escalation assignee; window perencanaan..penutupan. Scope decision same window (RLS itself has no stage limit).
8. backlog.sprintId and task.backlogItemId must belong to the same idea -> else 400 on that path. picUserId/mentoringPicId non-member -> FK 23503 -> 400 path "".
9. Network failure to Supabase -> 503 unavailable. (Ops lookup removed with the ops fallback.)
10. GET /ideas and /dashboard: newest 500 by updatedAt. IdeaSummary.rag and IdeaDetail.ragView only for perencanaan..penutupan (else null).
11. Unknown DB errors -> 500 {status:"error"}; only SQLSTATE code is logged, never message/details.
12. IT Leader feedback 2026-12-02 13:01 WIB: cost entry `period` is a date `YYYY-MM-DD` (DB `period date not null`, was text `YYYY-MM`); invalid -> 400 path `period` "format tanggal YYYY-MM-DD".
13. Weekly report (IT Leader verdict 2026-12-02 13:05 WIB): POST requires `weekStart`, `done`, `next` (`done`/`next` non-empty). `demoable` is optional (omit or "" ok, stored as ""), `blockers` is optional (omit or "" ok, stored as ""). PATCH any subset (at least one field). `weekStart` must be a Monday (WIB calendar date): 400 path `weekStart` "harus hari Senin", backed by DB check `extract(isodow from week_start) = 1`.
14. T4 decider text fixed everywhere to `bd` via `config_criteria.t4_go.deciderRole` (code already did this since PR1).
15. POST /ideas creates proposer + idea atomically via `bdpm.create_idea` (was 2 inserts). Errors: non-atasan `atasanId` -> 400 path `atasanId` "tidak valid"; missing `atasanId` when caller is not atasan -> 400 "wajib diisi" (checked before the RPC).
16. Accepted for phase 1: GET /ideas/[id]/escalations and /transitions return `[]` (200) for an unknown or hidden idea id, not 404.
17. GET /ideas/[id]/scope-changes: list, newest first (`created_at desc`).
18. Scope change `scheduleImpactDays` / `costImpactRp` are signed integers (negative = shorter / saving). No `>= 0` check in validator, types or DB.
19. GET /dashboard adds `monthlyCost: MonthlyCost[]` (plan vs actual per `YYYY-MM`, all ideas visible to the caller). Source: `cost_entries` kind `rencana` (plan) and `realisasi` (actual) grouped by month of `period`, read from view `bdpm.monthly_cost` (one query, not cut by the 1000-row API limit). `program_docs` cost totals are not per month and are not used.
20. Scope approval (phase 1) records the decision only (`scope_changes.status`, `decision_note`). It does NOT update the program doc, plan, schedule or costs. Locked by a test.
21. GET /members accepts `?role=bd|pm|atasan` (optional). FE intake `atasanId` select uses `GET /api/bdpm/members?role=atasan`. Missing or "" role = all members; unknown role -> 400 path `role` "pilihan tidak dikenal".
22. Repo / auth (plan change 2026-12-02 13:32 WIB): standalone repo `REDIGMA-Team/redigma-bdpm-tracker`, paths are repo-root (`app/api/bdpm`, `lib/bdpm`, `supabase/`). Existing Supabase auth; FE owns `/login`. No ops fallback: `Actor.opsRole` removed; non-member -> 403; member with no roles -> read-only.
23. POST /ideas/[id]/escalations (review fix 2026-12-02): runs `bdpm.apply_transition(decision escalate, from = to = current stage, reason = question)` so every escalation has its `stage_transitions` audit row (atomic). Allowed only where `escalate` is an edge (`pelaksanaan`, `pemantauan`); at `perencanaan` / `penutupan` -> 422 `illegal_transition` (with `allowed`). Window 403s (`read_only`, `stage_locked`) unchanged. Response unchanged: 201 `{ escalation }`.
24. GET /proposers `?q=`: `%`, `_` and `\` are matched literally (escaped), no longer dropped.
25. Unknown errors are 500 `{status:"error"}`; the old ops-unavailable 503 branch is removed (only Supabase network failure gives 503).
26. Operasional (2026-12-30): `GET/POST /follow-ups` dan `PATCH /follow-ups/[id]` untuk tugas dari rapat (tabel `bdpm.follow_ups`; `ready: false` bila tabelnya belum ada). Yang ditugasi hanya boleh menandai selesai atau membuka lagi; pembuat dan atasan boleh mengubah isi dan membatalkan. `GET /my-work`: tugas eksekusi pemanggil dan usulan perubahan yang menunggu. `POST /ideas/[id]/stop` `{reason}` khusus atasan, dari tahap mana pun (`bdpm.stop_idea`).
