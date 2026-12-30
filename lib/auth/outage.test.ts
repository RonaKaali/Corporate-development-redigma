import { describe, expect, it } from "vitest";
import { AuthUnavailableError, isAuthOutage, outageResponse, withAuthTimeout } from "./outage";

describe("gangguan database saat cek login", () => {
  it("berhenti menunggu setelah batas waktu", async () => {
    await expect(withAuthTimeout(new Promise(() => {}), 10)).rejects.toBeInstanceOf(AuthUnavailableError);
  });

  it("meneruskan hasil dan galat yang datang sebelum batas waktu", async () => {
    await expect(withAuthTimeout(Promise.resolve("ok"), 1000)).resolves.toBe("ok");
    await expect(withAuthTimeout(Promise.reject(new Error("x")), 1000)).rejects.toThrow("x");
  });

  it("membedakan gangguan dari sesi yang ditolak", () => {
    expect(isAuthOutage({ name: "AuthRetryableFetchError", status: 522 })).toBe(true);
    expect(isAuthOutage({ name: "AuthApiError", status: 500 })).toBe(true);
    expect(isAuthOutage({ name: "AuthApiError", status: 401 })).toBe(false);
    expect(isAuthOutage({ name: "AuthSessionMissingError", status: 400 })).toBe(false);
    expect(isAuthOutage(null)).toBe(false);
  });

  it("menjawab 503: pesan jelas untuk halaman, JSON untuk API", async () => {
    const page = outageResponse("/bdpm");
    expect(page.status).toBe(503);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(await page.text()).toContain("Database kantor sedang gangguan");
    const api = outageResponse("/api/bdpm/dashboard");
    expect(api.status).toBe(503);
    expect(await api.json()).toEqual({ status: "unavailable" });
  });
});
