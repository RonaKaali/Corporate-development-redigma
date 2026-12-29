import { describe, expect, it } from "vitest";
import { BdpmDbError, BdpmHttpError } from "./http";
import { applyTransition, createIdea, decideScopeChange, getConfig, getMonitoring, listScopeChanges, listIdeas, listMonthlyCost, listProposers, signOffClosing, updateChild, updateIdea, listNotulen } from "./repository";
import { fakeDb, okData, op } from "./testing/fake-db";
import type { FakeCall } from "./testing/fake-db";
import type { Actor, BdpmConfig } from "./types";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";
const bd: Actor = { userId: UUID_A, email: "bd@x", displayName: "BD", roles: ["bd"] };
const riski: Actor = { ...bd, roles: ["bd", "pm", "atasan"] };
const ragConfig = {
  hijau: { maxLateDays: 7, maxCostPct: 100 },
  kuning: { maxLateDays: 14, maxCostPct: 110 },
  openEscalationIsRed: true,
};

function httpStatus(error: unknown): number {
  return error instanceof BdpmHttpError ? error.httpStatus : -1;
}

function firstArg(call: FakeCall | undefined, name: string): unknown {
  return call ? op(call, name)[0]?.[0] : undefined;
}

describe("bdpm repository", () => {
  it("listProposers escapes LIKE wildcards instead of dropping them", async () => {
    const { db, calls } = fakeDb(() => okData([]));
    await listProposers(db, " 50%_a\\b ");
    expect(op(calls[0], "ilike")[0]).toEqual(["name", "%50\\%\\_a\\\\b%"]);
  });

  it("createIdea calls the create_idea RPC once with the new proposer fields", async () => {
    const { db, calls } = fakeDb(() => okData("idea-1"));
    const id = await createIdea(db, bd, {
      title: "Ide",
      summary: "",
      proposer: { name: "Budi", contact: "0812" },
      atasanId: UUID_B,
    });
    expect(id).toBe("idea-1");
    expect(calls.map((call) => call.table)).toEqual(["rpc:create_idea"]);
    expect(firstArg(calls[0], "rpc")).toEqual({
      p_title: "Ide",
      p_summary: "",
      p_atasan_id: UUID_B,
      p_proposer_id: null,
      p_proposer_name: "Budi",
      p_proposer_contact: "0812",
      p_proposer_organization: null,
      p_proposer_notes: null,
    });
  });

  it("createIdea passes an existing proposer id and surfaces RPC errors", async () => {
    const { db, calls } = fakeDb(() => ({ data: null, error: { code: "BD400", message: "x", details: "atasanId" } }));
    const error = await createIdea(db, bd, { title: "x", summary: "", proposer: { id: UUID_B }, atasanId: UUID_B }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(BdpmDbError);
    expect(firstArg(calls[0], "rpc")).toMatchObject({ p_proposer_id: UUID_B, p_proposer_name: null });
  });

  it("createIdea defaults atasan to the actor only when the actor holds atasan", async () => {
    const { db, calls } = fakeDb(() => okData("idea-2"));
    await createIdea(db, riski, { title: "x", summary: "", proposer: { id: UUID_B } });
    expect(firstArg(calls[0], "rpc")).toMatchObject({ p_atasan_id: UUID_A });
    const other = fakeDb(() => okData("x"));
    const error = await createIdea(other.db, bd, { title: "x", summary: "", proposer: { id: UUID_B } }).catch(
      (caught: unknown) => caught,
    );
    expect(httpStatus(error)).toBe(400);
    expect(other.calls).toEqual([]);
  });

  it("applyTransition calls the RPC with p_ args and maps the result", async () => {
    const { db, calls } = fakeDb(() =>
      okData({ transition_id: "t-1", rejection_notice_id: null, escalation_id: null, to_stage: "saring" }),
    );
    const result = await applyTransition(db, "idea-1", { decision: "go", toStage: "saring", expectedFromStage: "wawancara" });
    expect(result).toEqual({ transitionId: "t-1", rejectionNoticeId: null, escalationId: null });
    expect(calls[0]?.table).toBe("rpc:apply_transition");
    expect(firstArg(calls[0], "rpc")).toEqual({
      p_idea_id: "idea-1",
      p_decision: "go",
      p_to_stage: "saring",
      p_expected_from: "wawancara",
      p_reason: null,
      p_resubmit: null,
    });
  });

  it("updateChild scopes by child id and idea id and 404s when nothing matched", async () => {
    const { db, calls } = fakeDb(() => okData(null));
    const error = await updateChild(db, "tasks", "idea-1", "task-1", { status: "selesai" }).catch((caught: unknown) => caught);
    expect(httpStatus(error)).toBe(404);
    expect(calls[0]?.table).toBe("tasks");
    expect(firstArg(calls[0], "update")).toEqual({ status: "selesai" });
    expect(op(calls[0] as FakeCall, "eq")).toEqual([["id", "task-1"], ["idea_id", "idea-1"]]);
  });

  it("getConfig assembles the six config tables", async () => {
    const { db } = fakeDb((call) => {
      const value = (data: unknown, version = 1) => ({ key: "default", value: data, version });
      switch (call.table) {
        case "config_criteria":
          return okData([{ key: "t4_go", value: { fields: [], guidance: "g", deciderRole: "bd" }, version: 2 }]);
        case "config_rag":
          return okData([value(ragConfig)]);
        case "config_kpi":
          return okData([
            { key: "bd", value: { items: [{ key: "a", label: "A", formula: "f" }] }, version: 1 },
            { key: "pm", value: { items: [] }, version: 1 },
          ]);
        default:
          return okData([value({ x: 1 })]);
      }
    });
    const config: BdpmConfig = await getConfig(db);
    expect(config.version).toBe(2);
    expect(config.criteria.t4_go.deciderRole).toBe("bd");
    expect(config.rag).toEqual(ragConfig);
    expect(config.kpi.bd).toEqual([{ key: "a", label: "A", formula: "f" }]);
    expect(config.kpi.pm).toEqual([]);
  });

  it("listIdeas maps summaries and computes rag only for board stages", async () => {
    const { db } = fakeDb((call) => {
      if (call.table === "ideas") {
        return okData([
          { id: "i1", title: "A", current_stage: "wawancara", status: "aktif", bd_id: UUID_A, pm_id: null, atasan_id: UUID_B, created_at: "c", updated_at: "u", proposer: { name: "Budi" } },
          { id: "i2", title: "B", current_stage: "pelaksanaan", status: "aktif", bd_id: UUID_A, pm_id: UUID_A, atasan_id: UUID_B, created_at: "c", updated_at: "u", proposer: { name: "Sari" } },
        ]);
      }
      if (call.table === "escalations") return okData([{ idea_id: "i2" }]);
      return okData([]);
    });
    const ideas = await listIdeas(db, { stage: null, status: null }, ragConfig, "2026-12-02");
    expect(ideas.map((idea) => [idea.id, idea.proposerName, idea.rag])).toEqual([
      ["i1", "Budi", null],
      ["i2", "Sari", "merah"],
    ]);
  });

  it("listScopeChanges orders newest first within the idea", async () => {
    const { db, calls } = fakeDb(() =>
      okData([{ id: "s2", proposal: "p", reason: "r", schedule_impact_days: -3, cost_impact_rp: -500, status: "diajukan", decision_note: null }]),
    );
    const list = await listScopeChanges(db, "idea-1");
    expect(list[0]).toEqual({ id: "s2", proposal: "p", reason: "r", scheduleImpactDays: -3, costImpactRp: -500, status: "diajukan", decisionNote: null });
    expect(op(calls[0] as FakeCall, "eq")).toEqual([["idea_id", "idea-1"]]);
    expect(op(calls[0] as FakeCall, "order")).toEqual([["created_at", { ascending: false }]]);
  });

  it("listMonthlyCost reads the monthly_cost view oldest month first", async () => {
    const { db, calls } = fakeDb(() =>
      okData([
        { month: "2026-12", planned_rp: 1500, actual_rp: 700 },
        { month: "2027-01", planned_rp: 200, actual_rp: 0 },
      ]),
    );
    expect(await listMonthlyCost(db)).toEqual([
      { month: "2026-12", plannedRp: 1500, actualRp: 700 },
      { month: "2027-01", plannedRp: 200, actualRp: 0 },
    ]);
    expect(calls[0]?.table).toBe("monthly_cost");
    expect(op(calls[0] as FakeCall, "order")).toEqual([["month", { ascending: true }]]);
  });

  it("decideScopeChange refuses a change that is not diajukan", async () => {
    const { db, calls } = fakeDb(() => okData({ id: "s1", status: "disetujui" }));
    const error = await decideScopeChange(db, "idea-1", "s1", bd, { approve: true }).catch((caught: unknown) => caught);
    expect(httpStatus(error)).toBe(409);
    expect(calls.some((call) => call.ops.some(([name]) => name === "update"))).toBe(false);
  });

  it("decideScopeChange only records the decision on scope_changes (no plan or cost auto-update)", async () => {
    const { db, calls } = fakeDb((call) =>
      call.ops.some(([name]) => name === "update")
        ? okData({ id: "s1", status: "disetujui", cost_impact_rp: 5000 })
        : okData({ id: "s1", status: "diajukan" }),
    );
    await decideScopeChange(db, "idea-1", "s1", bd, { approve: true });
    expect(calls.map((call) => call.table)).toEqual(["scope_changes", "scope_changes"]);
    const writes = calls.filter((call) => call.ops.some(([name]) => ["insert", "update", "upsert", "delete"].includes(name)));
    expect(writes).toHaveLength(1);
    expect(firstArg(writes[0], "update")).toMatchObject({ status: "disetujui", decided_by: UUID_A });
  });

  it("signOffClosing refuses a missing or already signed closing", async () => {
    const missing = fakeDb(() => okData(null));
    expect(httpStatus(await signOffClosing(missing.db, "idea-1", bd).catch((caught: unknown) => caught))).toBe(409);
    const signed = fakeDb(() => okData({ idea_id: "idea-1", signed_off_by: UUID_B }));
    expect(httpStatus(await signOffClosing(signed.db, "idea-1", bd).catch((caught: unknown) => caught))).toBe(409);
  });

  it("getMonitoring sums planned and actual rupiah", async () => {
    const { db } = fakeDb((call) => {
      if (call.table === "cost_entries") {
        return okData([
          { id: "c1", kind: "rencana", amount_rp: 1000, period: "2026-12-01", note: null },
          { id: "c2", kind: "realisasi", amount_rp: 1050, period: "2026-12-01", note: null },
        ]);
      }
      if (call.table === "rag_states") return okData(null);
      return okData([]);
    });
    const monitoring = await getMonitoring(db, "idea-1", ragConfig, "2026-12-02");
    expect(monitoring.plannedRp).toBe(1000);
    expect(monitoring.actualRp).toBe(1050);
    expect(monitoring.costPct).toBe(105);
    expect(monitoring.rag.computed).toBe("kuning");
    expect(monitoring.costEntries[1]).toEqual({ id: "c2", kind: "realisasi", amountRp: 1050, period: "2026-12-01", note: null });
  });
});

describe("temuan 29 Des 2026 (repository)", () => {
  it("updateIdea menolak bila data sudah berubah sejak dibaca", async () => {
    const seen = "2026-12-29T01:00:00.000001+00:00";
    const { db, calls } = fakeDb((call) => (op(call, "update").length ? okData(null) : okData({ updated_at: "2026-12-29T02:00:00+00:00" })));
    const error = await updateIdea(db, UUID_A, { title: "B", expectedUpdatedAt: seen }).catch((e: unknown) => e);
    expect(httpStatus(error)).toBe(409);
    expect(op(calls[0], "eq")).toContainEqual(["updated_at", seen]);
    expect(firstArg(calls[0], "update")).toEqual({ title: "B" });
  });

  it("updateIdea tetap 404 bila idenya memang tidak bisa diubah", async () => {
    const seen = "2026-12-29T01:00:00+00:00";
    const { db } = fakeDb((call) => (op(call, "update").length ? okData(null) : okData({ updated_at: seen })));
    expect(httpStatus(await updateIdea(db, UUID_A, { title: "B", expectedUpdatedAt: seen }).catch((e: unknown) => e))).toBe(404);
  });

  it("tanda tangan sebelum penutupan diisi menjelaskan sebabnya", async () => {
    const { db } = fakeDb(() => okData(null));
    const error = await signOffClosing(db, UUID_A, bd).catch((e: unknown) => e);
    expect(error instanceof BdpmHttpError && error.body).toMatchObject({ status: "conflict", detail: expect.stringContaining("belum diisi") });
  });

  it("tanda tangan ditolak bila penutupan belum lengkap, karena setelah ditandatangani isinya terkunci", async () => {
    const { db, calls } = fakeDb(() => okData({ handover_notes: "ok", final_test_result: "", target_vs_actual: "x", lessons: "x", mentoring_plan: "x", mentoring_pic_id: UUID_A, prepared_by: UUID_A, signed_off_by: null }));
    const error = await signOffClosing(db, UUID_A, bd).catch((e: unknown) => e);
    expect(error instanceof BdpmHttpError && error.body).toEqual({ status: "criteria_unmet", missing: ["closing.final_test_result"] });
    expect(calls.some((call) => op(call, "update").length > 0)).toBe(false);
  });

  it("arsip notulen memberi tahu bila tabelnya belum dibuat", async () => {
    const { db } = fakeDb(() => ({ data: null, error: { code: "PGRST205", message: "no table" } }));
    expect(await listNotulen(db)).toEqual({ ready: false, notulen: [] });
  });

  it("arsip notulen mengembalikan daftar tanpa isi lengkapnya", async () => {
    const { db } = fakeDb(() => okData([{ id: "n", meeting_on: "2026-12-24", created_by: UUID_A, created_at: "t" }]));
    expect(await listNotulen(db)).toEqual({ ready: true, notulen: [{ id: "n", meetingOn: "2026-12-24", createdBy: UUID_A, createdAt: "t" }] });
  });
});
