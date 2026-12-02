import { describe, expect, it } from "vitest";
import { allowedActions, decide, evaluateCriteria, renderRejection, STAGE_EDGES } from "./stage-machine";
import type { Actor, ConfigCriteria, CriteriaResult, Decision, Stage, StageContext, TransitionInput } from "./types";

const config: ConfigCriteria = {
  scqa_complete: {
    fields: ["field1"],
    guidance: "guidance",
    deciderRole: "bd",
  },
  t3_go: {
    fields: ["field2"],
    guidance: "guidance",
    deciderRole: "atasan",
  },
  t4_go: {
    fields: ["field3"],
    guidance: "guidance",
    deciderRole: "bd",
  },
  closing_signed: {
    fields: ["field4"],
    guidance: "guidance",
    deciderRole: "atasan",
  },
};

const riski: Actor = {
  userId: "u-riski",
  email: "riski@example.com",
  displayName: "Riski",
  roles: ["bd", "pm", "atasan"],
};

const outsider: Actor = {
  userId: "u-noroles",
  email: "noroles@example.com",
  displayName: "No Roles",
  roles: [],
};

function idea(stage: Stage, overrides?: Partial<StageContext>): StageContext {
  return {
    id: "idea-1",
    currentStage: stage,
    status: "aktif",
    bdId: "u-riski",
    pmId: "u-riski",
    atasanId: "u-riski",
    ...overrides,
  };
}

describe("allowedActions", () => {
  it("wawancara + riski -> expected actions", () => {
    const act = allowedActions(idea("wawancara"), riski, config);
    expect(act).toEqual([
      { decision: "go", toStage: "saring", role: "bd", needsReason: false, criteriaKey: null },
      { decision: "no_go", toStage: "tidak_dilanjutkan", role: "bd", needsReason: true, criteriaKey: null },
    ]);
  });

  it("member without roles gets [] at wawancara", () => {
    const act = allowedActions(idea("wawancara"), outsider, config);
    expect(act).toEqual([]);
  });

  it("actor with bd role but not assigned gets []", () => {
    const unassignedIdea = idea("wawancara", { bdId: "u-other" });
    const act = allowedActions(unassignedIdea, riski, config);
    expect(act).toEqual([]);
  });

  it("terminal stages selesai and tidak_dilanjutkan give []", () => {
    expect(allowedActions(idea("selesai"), riski, config)).toEqual([]);
    expect(allowedActions(idea("tidak_dilanjutkan"), riski, config)).toEqual([]);
  });

  it("dokumen_kejelasan uses config deciderRole correctly", () => {
    const docIdea = idea("dokumen_kejelasan", { bdId: "u-riski" });
    const bdOnlyActor: Actor = {
      userId: "u-riski",
      email: "riski@example.com",
      displayName: "Riski",
      roles: ["bd"],
    };

    const actionsBdDecider = allowedActions(docIdea, bdOnlyActor, config);
    expect(actionsBdDecider.some(a => a.decision === "go" && a.toStage === "perencanaan" && a.criteriaKey === "t4_go")).toBe(true);

    const modifiedConfig: ConfigCriteria = {
      ...config,
      t4_go: {
        ...config.t4_go,
        deciderRole: "atasan",
      },
    };
    const atasanUnassignedIdea = idea("dokumen_kejelasan", { bdId: "u-riski", atasanId: "u-other" });
    const actionsAtasanDecider = allowedActions(atasanUnassignedIdea, bdOnlyActor, modifiedConfig);
    expect(actionsAtasanDecider.some(a => a.decision === "go" && a.toStage === "perencanaan")).toBe(false);
  });

  it("pelaksanaan + riski includes escalate toStage pelaksanaan needsReason true", () => {
    const act = allowedActions(idea("pelaksanaan"), riski, config);
    expect(act).toContainEqual({
      decision: "escalate",
      toStage: "pelaksanaan",
      role: "pm",
      needsReason: true,
      criteriaKey: null,
    });
  });

  it("STAGE_EDGES has 19 edges and no edge starts at a terminal stage", () => {
    expect(STAGE_EDGES.length).toBe(19);
    for (const edge of STAGE_EDGES) {
      expect(edge.from).not.toBe("selesai");
      expect(edge.from).not.toBe("tidak_dilanjutkan");
    }
  });
});

describe("evaluateCriteria", () => {
  it("a. ok with all fields filled", () => {
    const res = evaluateCriteria("t3_go", { field2: "ok" }, config, 3);
    expect(res).toEqual({ key: "t3_go", ok: true, missing: [], configVersion: 3 });
  });

  it("b. null, undefined, and empty string count as missing; 0 number counts as present", () => {
    const res = evaluateCriteria(
      "t3_go",
      { field2: 0, field3: null },
      { ...config, t3_go: { fields: ["field2", "field3", "field4", "field5"], guidance: "", deciderRole: "atasan" } },
      1
    );
    expect(res.ok).toBe(false);
    expect(res.missing).toEqual(["field3", "field4", "field5"]);
  });
});

describe("decide", () => {
  const mkInput = (
    decision: Decision,
    toStage: Stage,
    idea: StageContext,
    extra?: Partial<TransitionInput>,
  ): TransitionInput => ({
    decision,
    toStage,
    expectedFromStage: idea.currentStage,
    ...extra,
  });

  it("c. wawancara go -> ok plan", () => {
    const i = idea("wawancara");
    const r = decide(i, riski, mkInput("go", "saring", i), config, null, 1);
    if (!r.ok) throw new Error(r.error.kind);
    expect(r.plan).toEqual({
      fromStage: "wawancara",
      toStage: "saring",
      decision: "go",
      deciderRole: "bd",
      reason: null,
      criteriaSnapshot: { result: null, configVersion: 1 },
      newStatus: "aktif",
      createsEscalation: false,
      createsRejectionNotice: false,
    });
  });

  it("d. wawancara no_go with reason -> plan reason", () => {
    const i = idea("wawancara");
    const r = decide(i, riski, mkInput("no_go", "tidak_dilanjutkan", i, { reason: "  pasar kecil " }), config, null, 1);
    if (!r.ok) throw new Error(r.error.kind);
    expect(r.plan.reason).toBe("pasar kecil");
    expect(r.plan.newStatus).toBe("tidak_dilanjutkan");
    expect(r.plan.createsRejectionNotice).toBe(true);
  });

  it("e. no_go without reason -> error kind reason_required", () => {
    const i = idea("wawancara");
    const r = decide(i, riski, mkInput("no_go", "tidak_dilanjutkan", i, { reason: "   " }), config, null, 1);
    if (r.ok) throw new Error("expected error");
    expect(r.error.kind).toBe("reason_required");
  });

  it("f. expectedFromStage conflict", () => {
    const i = idea("wawancara");
    const r = decide(i, riski, mkInput("go", "saring", i, { expectedFromStage: "saring" }), config, null, 1);
    if (r.ok) throw new Error("expected error");
    expect(r.error.kind).toBe("conflict");
  });

  it("g. illegal transition and allowed length", () => {
    const i = idea("wawancara");
    const r = decide(i, riski, mkInput("go", "keputusan", i), config, null, 1);
    if (r.ok) throw new Error("expected error");
    expect(r.error.kind).toBe("illegal_transition");
    expect(r.error.allowed).toHaveLength(2);
  });

  it("h. forbidden role-less or unassigned", () => {
    const i = idea("wawancara");
    const r1 = decide(i, outsider, mkInput("go", "saring", i), config, null, 1);
    if (r1.ok) throw new Error("expected error");
    expect(r1.error.kind).toBe("forbidden");

    const i2 = idea("wawancara", { bdId: "u-other" });
    const r2 = decide(i2, riski, mkInput("go", "saring", i2), config, null, 1);
    if (r2.ok) throw new Error("expected error");
    expect(r2.error.kind).toBe("forbidden");
  });

  it("i. criteria_unmet checks", () => {
    const i = idea("keputusan");
    const r1 = decide(i, riski, mkInput("go", "dokumen_kejelasan", i), config, null, 1);
    if (r1.ok) throw new Error("expected error");
    expect(r1.error.kind).toBe("criteria_unmet");
    expect(r1.error.missing).toEqual(["field2"]);

    const badCrit: CriteriaResult = { key: "t3_go", ok: false, missing: ["field2"], configVersion: 1 };
    const r2 = decide(i, riski, mkInput("go", "dokumen_kejelasan", i), config, badCrit, 1);
    if (r2.ok) throw new Error("expected error");
    expect(r2.error.kind).toBe("criteria_unmet");

    const wrongCrit: CriteriaResult = { key: "scqa_complete", ok: true, missing: [], configVersion: 1 };
    const r3 = decide(i, riski, mkInput("go", "dokumen_kejelasan", i), config, wrongCrit, 1);
    if (r3.ok) throw new Error("expected error");
    expect(r3.error.kind).toBe("criteria_unmet");
    expect(r3.error.missing).toEqual(["field2"]);
  });

  it("j. keputusan go with ok t3_go criteria", () => {
    const i = idea("keputusan");
    const goodCrit: CriteriaResult = { key: "t3_go", ok: true, missing: [], configVersion: 1 };
    const r = decide(i, riski, mkInput("go", "dokumen_kejelasan", i), config, goodCrit, 1);
    if (!r.ok) throw new Error(r.error.kind);
    expect(r.plan.deciderRole).toBe("atasan");
    expect(r.plan.toStage).toBe("dokumen_kejelasan");
    expect(r.plan.criteriaSnapshot.result).toEqual(goodCrit);
  });

  it("k. pelaksanaan escalate", () => {
    const i = idea("pelaksanaan");
    const r = decide(i, riski, mkInput("escalate", "pelaksanaan", i, { reason: "kendala" }), config, null, 1);
    if (!r.ok) throw new Error(r.error.kind);
    expect(r.plan.fromStage).toBe("pelaksanaan");
    expect(r.plan.toStage).toBe("pelaksanaan");
    expect(r.plan.createsEscalation).toBe(true);
    expect(r.plan.newStatus).toBe("aktif");
  });

  it("l. penutupan close and terminal state", () => {
    const i = idea("penutupan");
    const goodCrit: CriteriaResult = { key: "closing_signed", ok: true, missing: [], configVersion: 1 };
    const r1 = decide(i, riski, mkInput("close", "selesai", i), config, goodCrit, 1);
    if (!r1.ok) throw new Error(r1.error.kind);
    expect(r1.plan.newStatus).toBe("selesai");

    const iTerm = idea("selesai", { status: "selesai" });
    const r2 = decide(iTerm, riski, mkInput("go", "saring", iTerm), config, null, 1);
    if (r2.ok) throw new Error("expected error");
    expect(r2.error.kind).toBe("illegal_transition");
  });

  it("m. decider follows config", () => {
    const i = idea("dokumen_kejelasan");
    const customConfig = {
      ...config,
      t4_go: { ...config.t4_go, deciderRole: "atasan" as const },
    };
    const goodCrit: CriteriaResult = { key: "t4_go", ok: true, missing: [], configVersion: 1 };
    const r = decide(i, riski, mkInput("go", "perencanaan", i), customConfig, goodCrit, 1);
    if (!r.ok) throw new Error(r.error.kind);
    expect(r.plan.deciderRole).toBe("atasan");

    const restrictedActor = { ...riski, roles: ["bd" as const] };
    const rForbidden = decide(i, restrictedActor, mkInput("go", "perencanaan", i), customConfig, goodCrit, 1);
    if (rForbidden.ok) throw new Error("expected error");
    expect(rForbidden.error.kind).toBe("forbidden");
  });
});

describe("renderRejection", () => {
  it("n. renderRejection replaces reason and syarat", () => {
    const tmpl = "Terima kasih, ide belum dilanjutkan karena {alasan}. Bisa diajukan ulang setelah {syarat}.";
    const res1 = renderRejection(tmpl, "pasar kecil", null);
    expect(res1).toBe("Terima kasih, ide belum dilanjutkan karena pasar kecil. Bisa diajukan ulang setelah -.");

    const res2 = renderRejection(tmpl, "pasar kecil", "data baru");
    expect(res2).toBe("Terima kasih, ide belum dilanjutkan karena pasar kecil. Bisa diajukan ulang setelah data baru.");
  });
});
