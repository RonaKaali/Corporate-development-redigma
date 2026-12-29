import { describe, expect, it } from "vitest";
import { createHttpApi, isOk } from "./api";
import { errorMessage, formatRp, formatWibTime, mondayOf, todayWib } from "./messages";
import type { ApiError } from "./types";

describe("errorMessage", () => {
  it.each<[ApiError, string]>([
    [{ status: "unauthorized" }, "Sesi habis. Silakan masuk lagi."],
    [{ status: "forbidden", reason: "read_only" }, "Ide ini sudah final, tidak bisa diubah."],
    [{ status: "forbidden", reason: "stage_locked" }, "Bagian ini terkunci di tahap sekarang."],
    [{ status: "forbidden" }, "Kamu tidak punya akses untuk aksi ini."],
    [{ status: "invalid", issues: [] }, "Data belum valid."],
    [{ status: "not_found" }, "Data tidak ditemukan. Mungkin sudah dihapus."],
    [{ status: "conflict" }, "Data sudah berubah atau bentrok. Muat ulang lalu coba lagi."],
    [{ status: "illegal_transition", allowed: [] }, "Aksi ini tidak berlaku di tahap sekarang."],
    [{ status: "criteria_unmet", missing: ["idea.pm_id"] }, "Syarat belum lengkap: PM ditunjuk"],
    [{ status: "unavailable" }, "Server tidak bisa menjangkau database atau jaringan terputus. Coba lagi sebentar."],
    [{ status: "error" }, "Terjadi kesalahan tak terduga di server. Coba lagi nanti. Kalau berulang, hubungi admin."],
  ])("memetakan $status", (error, message) => {
    expect(errorMessage(error)).toBe(message);
  });

  it("memuat rincian error", () => {
    expect(errorMessage({
      status: "invalid",
      issues: [{ path: "title", message: "Judul wajib diisi" }],
    })).toBe("Data belum valid: Judul wajib diisi");
    expect(errorMessage({ status: "conflict", currentStage: "saring" }))
      .toBe("Tahap ide sudah berubah ke Saring. Muat ulang lalu coba lagi.");
  });

  it("memformat uang dan tanggal WIB", () => {
    expect(formatRp(1_234_000)).toBe("Rp1.234.000");
    expect(formatRp(null)).toBe("-");
    expect(todayWib(new Date("2026-01-01T18:00:00Z"))).toBe("2026-01-02");
  });
});

describe("createHttpApi", () => {
  it("memetakan HTML 404", async () => {
    const fetcher = async () => new Response("<h1>404</h1>", {
      status: 404,
      headers: { "content-type": "text/html" },
    });
    expect(await createHttpApi(fetcher as typeof fetch).getIdea("x")).toEqual({ status: "not_found" });
  });

  it("memetakan network error", async () => {
    const fetcher = async (): Promise<Response> => {
      throw new Error("offline");
    };
    expect(await createHttpApi(fetcher as typeof fetch).me()).toEqual({ status: "unavailable" });
  });

  it("meneruskan envelope 409", async () => {
    const fetcher = async () => Response.json(
      { status: "conflict", currentStage: "saring" },
      { status: 409 },
    );
    expect(await createHttpApi(fetcher as typeof fetch).getIdea("x")).toEqual({
      status: "conflict",
      currentStage: "saring",
    });
  });
});

describe("formatWibTime", () => {
  it("shows a UTC timestamp in WIB", () => {
    expect(formatWibTime("2026-12-02T05:44:00Z")).toMatch(/2 Des 2026.*12[.:]44 WIB$/);
  });
  it("shows a dash for empty values", () => {
    expect(formatWibTime(null)).toBe("-");
  });
});

describe("createHttpApi status mapping (PR2)", () => {
  it("menerima envelope 201 sebagai sukses", async () => {
    const fetcher = async () => Response.json({ status: "ok", actor: { userId: "x" } }, { status: 201 });
    const result = await createHttpApi(fetcher as typeof fetch).me();
    expect(isOk(result)).toBe(true);
  });

  it("memetakan HTML 400 ke invalid dan 422 ke illegal_transition", async () => {
    const html = (status: number) => async () => new Response("<h1>err</h1>", { status, headers: { "content-type": "text/html" } });
    expect(await createHttpApi(html(400) as typeof fetch).me()).toEqual({ status: "invalid", issues: [] });
    expect(await createHttpApi(html(422) as typeof fetch).me()).toEqual({ status: "illegal_transition", allowed: [] });
    expect(await createHttpApi(html(500) as typeof fetch).me()).toEqual({ status: "error" });
  });
});

describe("mondayOf", () => {
  it("returns the Monday of the week, including for Sunday and month boundaries", () => {
    expect(mondayOf("2026-01-05")).toBe("2026-01-05");
    expect(mondayOf("2026-01-11")).toBe("2026-01-05");
    expect(mondayOf("2026-03-01")).toBe("2026-02-23");
  });
});

describe("pesan yang jelas (temuan 29 Des 2026)", () => {
  it("bentrok dengan penjelasan memakai penjelasannya", () => {
    expect(errorMessage({ status: "conflict", detail: "Penutupan belum diisi." })).toBe("Penutupan belum diisi.");
  });
  it("syarat serah terima disebut dengan bahasa biasa", () => {
    expect(errorMessage({ status: "criteria_unmet", missing: ["handover.used_by_user", "handover.maintenance_to_data_it"] }))
      .toBe("Syarat belum lengkap: Sudah dipakai user penerima, Maintenance diserahkan ke Data IT");
  });
});
