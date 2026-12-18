import { describe, expect, it } from "vitest";
import type * as T from "./types";
import { rollupByMonth, monthLabel } from "./rollup";
import { blockersText } from "./messages";

describe("Rollup & Messages", () => {
  it("rollupByMonth groups by month and keeps full dates, ignores malformed period", () => {
    const entries: T.CostEntry[] = [
      { id: "1", kind: "rencana", amountRp: 1000, period: "2026-01-15", note: null },
      { id: "2", kind: "realisasi", amountRp: 500, period: "2026-01-20", note: null },
      { id: "3", kind: "rencana", amountRp: 2000, period: "2026-02-10", note: null },
      { id: "4", kind: "rencana", amountRp: 999, period: "malformed", note: null },
    ];
    const result = rollupByMonth(entries);
    expect(result).toEqual([
      { month: "2026-01", plannedRp: 1000, actualRp: 500 },
      { month: "2026-02", plannedRp: 2000, actualRp: 0 },
    ]);
  });

  it("monthLabel formats valid months and returns malformed unchanged", () => {
    expect(monthLabel("2026-01")).toBe("Jan 2026");
    expect(monthLabel("2026-12")).toBe("Des 2026");
    expect(monthLabel("invalid")).toBe("invalid");
    expect(monthLabel("2026-13")).toBe("2026-13");
  });

  it("blockersText handles empty/whitespace/null and non-empty", () => {
    expect(blockersText(null)).toBe("Tidak ada hambatan");
    expect(blockersText(undefined)).toBe("Tidak ada hambatan");
    expect(blockersText("   ")).toBe("Tidak ada hambatan");
    expect(blockersText("Ada kendala")).toBe("Ada kendala");
  });
});
