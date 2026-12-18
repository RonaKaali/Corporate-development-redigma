import type { Role, Stage, IdeaStatus, Decision, CriteriaKey, ConfigCriteria, CriteriaResult, CriteriaFacts, StageContext, Actor, AllowedAction, TransitionInput, TransitionPlan, TransitionError } from "./types";

export interface StageEdge {
  from: Stage;
  decision: Decision;
  to: Stage;
  role: Role;
  gate: CriteriaKey | null;
  checksCriteria: boolean;
  needsReason: boolean;
}

const edge = (
  from: Stage,
  decision: Decision,
  to: Stage,
  role: Role,
  gate: CriteriaKey | null,
  checksCriteria: boolean,
  needsReason: boolean
): StageEdge => ({ from, decision, to, role, gate, checksCriteria, needsReason });

export const STAGE_EDGES: readonly StageEdge[] = [
  edge("wawancara", "go", "saring", "bd", null, false, false),
  edge("wawancara", "no_go", "tidak_dilanjutkan", "bd", null, false, true),
  edge("saring", "go", "validasi_scqa", "bd", null, false, false),
  edge("saring", "no_go", "tidak_dilanjutkan", "bd", null, false, true),
  edge("validasi_scqa", "go", "keputusan", "bd", "scqa_complete", true, false),
  edge("validasi_scqa", "no_go", "tidak_dilanjutkan", "bd", "scqa_complete", false, true),
  edge("keputusan", "go", "dokumen_kejelasan", "atasan", "t3_go", true, false),
  edge("keputusan", "no_go", "tidak_dilanjutkan", "atasan", "t3_go", false, true),
  edge("keputusan", "return", "validasi_scqa", "atasan", "t3_go", false, true),
  edge("dokumen_kejelasan", "go", "perencanaan", "bd", "t4_go", true, false),
  edge("dokumen_kejelasan", "return", "keputusan", "bd", "t4_go", false, true),
  edge("perencanaan", "go", "pelaksanaan", "pm", null, false, false),
  edge("pelaksanaan", "go", "pemantauan", "pm", null, false, false),
  edge("pelaksanaan", "escalate", "pelaksanaan", "pm", null, false, true),
  edge("pemantauan", "escalate", "pemantauan", "pm", null, false, true),
  edge("pemantauan", "return", "pelaksanaan", "pm", null, false, true),
  edge("pemantauan", "close", "penutupan", "pm", null, false, false),
  edge("penutupan", "return", "pemantauan", "atasan", "closing_signed", false, true),
  edge("penutupan", "close", "selesai", "atasan", "closing_signed", true, false)
];

export const effectiveRole = (edge: StageEdge, config: ConfigCriteria): Role => {
  if (edge.gate !== null && config[edge.gate]) {
    return config[edge.gate].deciderRole;
  }
  return edge.role;
};

export const assignedUserId = (idea: StageContext, role: Role): string | null => {
  if (role === "bd") return idea.bdId;
  if (role === "pm") return idea.pmId;
  if (role === "atasan") return idea.atasanId;
  return null;
};

export const allowedActions = (
  idea: StageContext,
  actor: Actor,
  config: ConfigCriteria
): AllowedAction[] => {
  if (idea.status !== "aktif") return [];
  const hasBdPmRole = actor.roles.includes("bd") || actor.roles.includes("pm") || actor.roles.includes("atasan");
  if (!hasBdPmRole) return [];

  const actions: AllowedAction[] = [];
  for (const e of STAGE_EDGES) {
    if (e.from === idea.currentStage) {
      const role = effectiveRole(e, config);
      if (actor.roles.includes(role) && actor.userId === assignedUserId(idea, role)) {
        actions.push({
          decision: e.decision,
          toStage: e.to,
          role,
          needsReason: e.needsReason,
          criteriaKey: e.checksCriteria ? e.gate : null
        });
      }
    }
  }
  return actions;
};
export type DecideResult = { ok: true; plan: TransitionPlan } | { ok: false; error: TransitionError };

export const evaluateCriteria = (
  key: CriteriaKey,
  facts: CriteriaFacts,
  config: ConfigCriteria,
  configVersion: number
): CriteriaResult => {
  const fields = config[key]?.fields ?? [];
  const missing: string[] = [];
  for (const field of fields) {
    const val = facts[field];
    if (val === undefined || val === null) {
      missing.push(field);
    } else if (typeof val === "string" && val.trim() === "") {
      missing.push(field);
    }
  }
  return {
    key,
    ok: missing.length === 0,
    missing,
    configVersion
  };
};

export const newStatusFor = (to: Stage): IdeaStatus => {
  if (to === "tidak_dilanjutkan") return "tidak_dilanjutkan";
  if (to === "selesai") return "selesai";
  return "aktif";
};

export const decide = (
  idea: StageContext,
  actor: Actor,
  input: TransitionInput,
  config: ConfigCriteria,
  criteria: CriteriaResult | null,
  configVersion: number
): DecideResult => {
  if (input.expectedFromStage !== idea.currentStage) {
    return {
      ok: false,
      error: { kind: "conflict" }
    };
  }

  const allowed = allowedActions(idea, actor, config);
  const edge = STAGE_EDGES.find(
    (e) => e.from === idea.currentStage && e.decision === input.decision && e.to === input.toStage
  );

  if (!edge || idea.status !== "aktif") {
    return {
      ok: false,
      error: { kind: "illegal_transition", allowed }
    };
  }

  const role = effectiveRole(edge, config);
  const assigned = assignedUserId(idea, role);
  if (!actor.roles.includes(role) || actor.userId !== assigned) {
    return {
      ok: false,
      error: { kind: "forbidden", allowed }
    };
  }

  const trimmedReason = input.reason ? input.reason.trim() : "";
  if (edge.needsReason && (!input.reason || trimmedReason === "")) {
    return {
      ok: false,
      error: { kind: "reason_required", allowed }
    };
  }

  if (edge.checksCriteria) {
    const fields = edge.gate ? config[edge.gate]?.fields ?? [] : [];
    if (!criteria || criteria.key !== edge.gate || !criteria.ok) {
      return {
        ok: false,
        error: {
          kind: "criteria_unmet",
          missing: criteria && criteria.key === edge.gate ? criteria.missing : fields,
          allowed
        }
      };
    }
  }

  const plan: TransitionPlan = {
    fromStage: idea.currentStage,
    toStage: edge.to,
    decision: edge.decision,
    deciderRole: role,
    reason: trimmedReason === "" ? null : trimmedReason,
    criteriaSnapshot: {
      result: edge.checksCriteria ? criteria : null,
      configVersion
    },
    newStatus: newStatusFor(edge.to),
    createsEscalation: edge.decision === "escalate",
    createsRejectionNotice: edge.decision === "no_go"
  };

  return {
    ok: true,
    plan
  };
};

export const renderRejection = (
  template: string,
  reason: string,
  resubmitCondition: string | null
): string => {
  const syarat = resubmitCondition ?? "-";
  return template.replaceAll("{alasan}", reason).replaceAll("{syarat}", syarat);
};
