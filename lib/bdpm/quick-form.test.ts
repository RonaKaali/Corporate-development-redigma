import { describe, expect, it } from "vitest";
import { validate, type FieldSpec } from "@/components/bdpm/quick-form";

const fields: FieldSpec[] = [
  { name: "proposal", label: "Usulan perubahan", kind: "textarea", required: true },
  { name: "days", label: "Dampak jadwal", kind: "int", required: true },
  { name: "cost", label: "Dampak biaya", kind: "rp", required: true },
  { name: "note", label: "Catatan" },
];

describe("validate", () => {
  it("accepts a complete scope change form", () => {
    expect(validate(fields, { proposal: "Tambah fitur", days: "3", cost: "1.500.000", note: "" })).toEqual({});
  });

  it("requires the required fields and leaves optional ones alone", () => {
    expect(validate(fields, { proposal: " ", days: "", cost: "", note: "" })).toEqual({
      proposal: "Usulan perubahan wajib diisi",
      days: "Dampak jadwal wajib diisi",
      cost: "Dampak biaya wajib diisi",
    });
  });

  it("rejects fractions, negatives and text in whole-number and rupiah fields", () => {
    const errors = validate(fields, { proposal: "x", days: "1,5", cost: "-5", note: "" });
    expect(errors.days).toBe("Dampak jadwal harus bilangan bulat, 0 atau lebih");
    expect(errors.cost).toBe("Dampak biaya harus angka rupiah");
    expect(validate(fields, { proposal: "x", days: "-1", cost: "0", note: "" }).days).toBeDefined();
    expect(validate(fields, { proposal: "x", days: "abc", cost: "0", note: "" }).days).toBeDefined();
  });

  it("allows negatives only on signed fields", () => {
    const signed: FieldSpec[] = [
      { name: "days", label: "Dampak jadwal", kind: "int", signed: true },
      { name: "cost", label: "Dampak biaya", kind: "rp", signed: true },
    ];
    expect(validate(signed, { days: "-2", cost: "-1.500.000" })).toEqual({});
    expect(validate(signed, { days: "1,5", cost: "abc" })).toEqual({
      days: "Dampak jadwal harus bilangan bulat",
      cost: "Dampak biaya harus angka rupiah",
    });
  });

  it("requires a Monday for monday fields", () => {
    const week: FieldSpec[] = [{ name: "week", label: "Minggu mulai", kind: "monday", required: true }];
    expect(validate(week, { week: "2026-01-05" })).toEqual({});
    expect(validate(week, { week: "2026-01-06" })).toEqual({ week: "Minggu mulai harus hari Senin" });
  });
});
