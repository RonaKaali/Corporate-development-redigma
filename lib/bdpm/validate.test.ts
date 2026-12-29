import { describe, expect, it } from "vitest"
import { BdpmInputError, parseCreateIdea, parseUpdateIdea, parseTransition, parseSprint, parseSprintPatch, parseTask, parseWeeklyReport, parseWeeklyReportPatch, parseCostEntry, parseRagOverride, parseScopeDecision, parseScopeChange, parseProgramDoc, parseUuidParam, parseClosing, parseNotulen } from "./validate"
import type { WeeklyReportInput } from "./types"

function issuesOf(fn: () => unknown): { path: string; message: string }[] {
  try {
    fn()
  } catch (err) {
    if (err instanceof BdpmInputError) {
      return err.issues
    }
    throw err
  }
  throw new Error("Expected BdpmInputError to be thrown")
}

describe("bdpm validate", () => {
  it("parseCreateIdea accepts new proposer, trims title, default summary", () => {
    const res = parseCreateIdea({
      title: "  New Idea  ",
      proposer: {
        name: "  John Doe  ",
        contact: "john@example.com",
      },
    })
    expect(res.title).toBe("New Idea")
    expect(res.summary).toBe("")
    expect(res.proposer).toEqual({
      name: "John Doe",
      contact: "john@example.com",
    })
  })

  it("parseCreateIdea accepts proposer {id: valid uuid} and atasanId", () => {
    const res = parseCreateIdea({
      title: "Idea with ID",
      proposer: { id: "123e4567-e89b-12d3-a456-426614174000" },
      atasanId: "987f6543-e21b-32d3-a456-426614174000",
    })
    expect(res.atasanId).toBe("987f6543-e21b-32d3-a456-426614174000")
  })

  it("parseCreateIdea collects issues for missing title AND proposer.name", () => {
    const issues = issuesOf(() => parseCreateIdea({
      proposer: {},
    }))
    expect(issues).toContainEqual({ path: "title", message: "wajib diisi" })
    expect(issues).toContainEqual({ path: "proposer.name", message: "wajib diisi" })
  })

  it("non-object body (array, null, x) -> issue path", () => {
    const issuesArray = issuesOf(() => parseCreateIdea([]))
    expect(issuesArray).toContainEqual({ path: "", message: "body harus objek" })

    const issuesNull = issuesOf(() => parseCreateIdea(null))
    expect(issuesNull).toContainEqual({ path: "", message: "body harus objek" })

    const issuesStr = issuesOf(() => parseCreateIdea("x"))
    expect(issuesStr).toContainEqual({ path: "", message: "body harus objek" })
  })

  it("parseTransition valid; bad decision -> path decision; bad stage -> path toStage", () => {
    const valid = parseTransition({
      decision: "go",
      toStage: "saring",
      expectedFromStage: "wawancara",
    })
    expect(valid.decision).toBe("go")

    const badDecision = issuesOf(() => parseTransition({
      decision: "invalid",
      toStage: "saring",
      expectedFromStage: "wawancara",
    }))
    expect(badDecision).toContainEqual({ path: "decision", message: "pilihan tidak dikenal" })

    const badStage = issuesOf(() => parseTransition({
      decision: "go",
      toStage: "invalid_stage",
      expectedFromStage: "wawancara",
    }))
    expect(badStage).toContainEqual({ path: "toStage", message: "pilihan tidak dikenal" })
  })

  it("parseUpdateIdea {} -> issue path; {pmId: null} ok returns pmId null", () => {
    const emptyIssues = issuesOf(() => parseUpdateIdea({}))
    expect(emptyIssues).toContainEqual({ path: "", message: "tidak ada perubahan" })

    const res = parseUpdateIdea({ pmId: null })
    expect(res.pmId).toBeNull()
  })

  it("parseSprint endsOn before startsOn -> path endsOn; invalid date 2026-02-30 -> path startsOn", () => {
    const badEnds = issuesOf(() => parseSprint({
      name: "Sprint 1",
      startsOn: "2026-03-01",
      endsOn: "2026-02-28",
    }))
    expect(badEnds).toContainEqual({ path: "endsOn", message: "harus >= tanggal mulai" })

    const badDate = issuesOf(() => parseSprint({
      name: "Sprint 1",
      startsOn: "2026-02-30",
      endsOn: "2026-03-05",
    }))
    expect(badDate).toContainEqual({ path: "startsOn", message: "format tanggal YYYY-MM-DD" })
  })

  it("parseSprintPatch({goal:x}) returns {goal:x} only (no defaults); parseSprintPatch({}) throws", () => {
    const patched = parseSprintPatch({ goal: "x" })
    expect(patched).toEqual({ goal: "x" })
    expect(patched).not.toHaveProperty("name")
    expect(patched).not.toHaveProperty("startsOn")

    const emptyPatch = issuesOf(() => parseSprintPatch({}))
    expect(emptyPatch).toContainEqual({ path: "", message: "tidak ada perubahan" })
  })

  it("parseTask defaults status belum; dueOn null allowed", () => {
    const task = parseTask({ title: "Task 1", dueOn: null })
    expect(task.status).toBe("belum")
    expect(task.dueOn).toBeNull()
  })

  it("parseWeeklyReport weekStart 2026-12-01 (Tuesday) -> path weekStart; 2026-11-30 (Monday) ok", () => {
    const badDay = issuesOf(() => parseWeeklyReport({
      weekStart: "2026-12-01", done: "a", next: "b", demoable: "c",
    }))
    expect(badDay).toContainEqual({ path: "weekStart", message: "harus hari Senin" })

    const goodDay = parseWeeklyReport({
      weekStart: "2026-11-30", done: "a", next: "b", demoable: "c",
    })
    expect(goodDay.weekStart).toBe("2026-11-30")
  })

  it("parseWeeklyReport: done/next required non-empty; demoable and blockers optional", () => {
    const input: WeeklyReportInput = { weekStart: "2026-11-30", done: "a", next: "b" }
    expect(parseWeeklyReport(input)).toEqual({ ...input, blockers: "", demoable: "" })
    expect(parseWeeklyReport({ ...input, demoable: "" }).demoable).toBe("")
    const missing = issuesOf(() => parseWeeklyReport({ weekStart: "2026-11-30", done: " ", demoable: "x" }))
    expect(missing.map((issue) => issue.path).sort()).toEqual(["done", "next"])
    expect(parseWeeklyReportPatch({ blockers: "vendor" })).toEqual({ blockers: "vendor" })
  })

  it("parseCostEntry period is a date YYYY-MM-DD", () => {
    expect(parseCostEntry({ kind: "rencana", amountRp: 100, period: "2026-12-01" }).period).toBe("2026-12-01")
    for (const period of ["2026-12", "2026-02-30", 202612]) {
      expect(issuesOf(() => parseCostEntry({ kind: "rencana", amountRp: 100, period }))).toContainEqual({
        path: "period",
        message: "format tanggal YYYY-MM-DD",
      })
    }
  })

  it("parseCostEntry amountRp -1 and 1.5 -> path amountRp", () => {
    const badAmount = issuesOf(() => parseCostEntry({
      kind: "rencana",
      amountRp: -1,
      period: "2026-01-01",
    }))
    expect(badAmount).toContainEqual({ path: "amountRp", message: "harus bilangan bulat >= 0" })

    const badFloat = issuesOf(() => parseCostEntry({
      kind: "rencana",
      amountRp: 1.5,
      period: "2026-01-01",
    }))
    expect(badFloat).toContainEqual({ path: "amountRp", message: "harus bilangan bulat >= 0" })

  })

  it("parseRagOverride {color:null} ok; {color:merah} without reason -> path reason; {color:ungu, reason:x} -> path color", () => {
    const okNull = parseRagOverride({ color: null })
    expect(okNull.color).toBeNull()

    const missingReason = issuesOf(() => parseRagOverride({ color: "merah" }))
    expect(missingReason).toContainEqual({ path: "reason", message: "wajib diisi" })

    const badColor = issuesOf(() => parseRagOverride({ color: "ungu", reason: "x" }))
    expect(badColor).toContainEqual({ path: "color", message: "pilihan tidak dikenal" })
  })

  it("parseScopeChange allows negative impacts (scope reduction) but not fractions", () => {
    const out = parseScopeChange({ proposal: "kurangi", reason: "hemat", scheduleImpactDays: -5, costImpactRp: -2000000 })
    expect(out.scheduleImpactDays).toBe(-5)
    expect(out.costImpactRp).toBe(-2000000)
    expect(issuesOf(() => parseScopeChange({ proposal: "a", reason: "b", costImpactRp: -1.5 }))).toContainEqual({
      path: "costImpactRp",
      message: "harus bilangan bulat",
    })
  })

  it("parseScopeDecision {approve:yes} -> path approve", () => {
    const badApprove = issuesOf(() => parseScopeDecision({ approve: "yes" }))
    expect(badApprove).toContainEqual({ path: "approve", message: "harus boolean" })
  })

  it("parseProgramDoc {} throws; {costEstimateRp: 5000000} ok", () => {
    const emptyDoc = issuesOf(() => parseProgramDoc({}))
    expect(emptyDoc).toContainEqual({ path: "", message: "tidak ada perubahan" })

    const validDoc = parseProgramDoc({ costEstimateRp: 5000000 })
    expect(validDoc.costEstimateRp).toBe(5000000)
  })

  it("parseUuidParam(abc,id) throws path id", () => {
    const badUuid = issuesOf(() => parseUuidParam("abc", "id"))
    expect(badUuid).toContainEqual({ path: "id", message: "format uuid salah" })
  })
})


describe("field objective & rencana kerja (Corporate Development)", () => {
  it("ubah ide menerima objective + workplan yang dirapikan", () => {
    const out = parseUpdateIdea({
      projectKind: "alat_internal",
      targetOn: "2026-12-31",
      involvedDivisions: [" ADV ", "CS", "ADV"],
      onHold: true,
      progressPct: 79.6,
      picName: "Mojo",
      workplan: { holdReason: "Fokus UNISA", steps: [{ title: "Observasi", done: true, doneOn: "2026-12-01" }], hacker: "<x>" },
    });
    expect(out).toMatchObject({ projectKind: "alat_internal", involvedDivisions: ["ADV", "CS"], onHold: true, progressPct: 80 });
    expect(out.workplan).toMatchObject({ holdReason: "Fokus UNISA", steps: [{ title: "Observasi", done: true }] });
    expect(out.workplan as unknown as Record<string, unknown>).not.toHaveProperty("hacker");
  });

  it("menolak nilai objective yang salah", () => {
    expect(() => parseUpdateIdea({ projectKind: "lain" })).toThrow(BdpmInputError);
    expect(() => parseUpdateIdea({ progressPct: 120 })).toThrow(BdpmInputError);
    expect(() => parseUpdateIdea({ targetOn: "31-12-2026" })).toThrow(BdpmInputError);
    expect(() => parseUpdateIdea({ workplan: "teks" })).toThrow(BdpmInputError);
    expect(() => parseUpdateIdea({ workplan: { updates: Array.from({ length: 3000 }, (_, i) => ({ on: "2026-12-01", note: "x".repeat(100), id: String(i) })) } })).toThrow(BdpmInputError);
  });

  it("buat ide boleh membawa objective", () => {
    const out = parseCreateIdea({ title: "Ide", proposer: { name: "A", contact: "a@b.c" }, priority: "tinggi", picName: "Hilal" });
    expect(out).toMatchObject({ priority: "tinggi", picName: "Hilal" });
  });
});

describe("mengosongkan isian", () => {
  it("dokumen program dan penutupan menerima null untuk angka dan orang", () => {
    expect(parseProgramDoc({ problem: "", costEstimateRp: null, bigPlanBudgetRp: null })).toEqual({ problem: "", costEstimateRp: null, bigPlanBudgetRp: null });
    expect(parseClosing({ lessons: "", mentoringPicId: null })).toEqual({ lessons: "", mentoringPicId: null });
  });
  it("expectedUpdatedAt saja bukan perubahan, dan harus berupa waktu", () => {
    expect(() => parseUpdateIdea({ expectedUpdatedAt: "2026-12-29T01:02:03.123456+00:00" })).toThrow();
    expect(() => parseUpdateIdea({ title: "A", expectedUpdatedAt: "ngawur" })).toThrow();
    expect(parseUpdateIdea({ title: "A", expectedUpdatedAt: "2026-12-29T01:02:03.123456+00:00" })).toEqual({ title: "A", expectedUpdatedAt: "2026-12-29T01:02:03.123456+00:00" });
  });
  it("notulen weekly: tanggal dan isi wajib", () => {
    expect(parseNotulen({ meetingOn: "2026-12-24", markdown: "# A" })).toEqual({ meetingOn: "2026-12-24", markdown: "# A" });
    expect(() => parseNotulen({ meetingOn: "2026-12-24", markdown: " " })).toThrow();
  });
});
