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
