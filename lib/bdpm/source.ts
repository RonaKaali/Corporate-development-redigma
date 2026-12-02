import type { BdpmApi } from "./api";
import { createHttpApi } from "./api";
import { createMockApi } from "./mock-api";

const KEY = "bdpm-mock-v1";
let cached: BdpmApi | undefined;

export function getBdpmApi(): BdpmApi {
  if (cached) return cached;
  if (process.env.NEXT_PUBLIC_BDPM_MOCK !== "1") return (cached = createHttpApi());

  let storage: Storage | null = typeof window === "undefined" ? null : window.localStorage;
  let delayMs: number | undefined;
  let fail: "unavailable" | null | undefined;

  if (typeof window !== "undefined") {
    const mode = new URLSearchParams(window.location.search).get("mock");
    if (mode === "lambat") delayMs = 1500;
    if (mode === "gagal") fail = "unavailable";
    if (mode === "kosong") storage = null;
  }

  return (cached = createMockApi({ storage, delayMs, fail }));
}

export function resetMock(): void {
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
  cached = undefined;
}
