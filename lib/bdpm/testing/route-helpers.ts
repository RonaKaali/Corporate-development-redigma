import type { Actor, BdpmConfig, StageContext } from "@/lib/bdpm/types";

export const IDEA_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const CHILD_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
export const BD_ID = "11111111-1111-4111-8111-111111111111";
export const PM_ID = "22222222-2222-4222-8222-222222222222";
export const ATASAN_ID = "33333333-3333-4333-8333-333333333333";

const person = (userId: string, roles: Actor["roles"]): Actor => ({ userId, email: `${userId}@x`, displayName: userId, roles });
export const bdActor = person(BD_ID, ["bd"]);
export const pmActor = person(PM_ID, ["pm"]);
export const atasanActor = person(ATASAN_ID, ["atasan"]);
/** bdpm member with no roles: read-only. */
export const reader: Actor = person("44444444-4444-4444-8444-444444444444", []);

export function ideaAt(currentStage: StageContext["currentStage"]): StageContext {
  const status = currentStage === "selesai" ? "selesai" : currentStage === "tidak_dilanjutkan" ? "tidak_dilanjutkan" : "aktif";
  return { id: IDEA_ID, currentStage, status, bdId: BD_ID, pmId: PM_ID, atasanId: ATASAN_ID };
}

export const testConfig = {
  version: 1,
  criteria: {
    scqa_complete: { fields: [], guidance: "", deciderRole: "bd" },
    t3_go: { fields: [], guidance: "", deciderRole: "atasan" },
    t4_go: { fields: [], guidance: "", deciderRole: "bd" },
    closing_signed: { fields: [], guidance: "", deciderRole: "atasan" },
  },
  rag: { hijau: { maxLateDays: 7, maxCostPct: 100 }, kuning: { maxLateDays: 14, maxCostPct: 110 }, openEscalationIsRed: true },
  approval: {
    scopeChange: { proposerRole: "pm", approverRole: "atasan" },
    budgetIncrease: { proposerRole: "pm", approverRole: "atasan", alwaysNeedsApproval: true },
  },
  closing: { preparerRole: "pm", signerRole: "atasan", defaultMentoringPic: "assigned_pm" },
  feedback: { template: "", requiredFields: [] },
  kpi: { bd: [], pm: [] },
} satisfies BdpmConfig;

export function params<P>(value: P): { params: Promise<P> } {
  return { params: Promise.resolve(value) };
}

export function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(`http://localhost${url}`, body === undefined ? { method } : { method, body: JSON.stringify(body) });
}
