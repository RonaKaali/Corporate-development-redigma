import type { BdpmApi } from "./api";
import { createHttpApi } from "./api";
import { createDemoApi } from "./demo-api";
import { isDemoMode } from "./demo-mode";

let cached: BdpmApi | undefined;

/** Mode demo lokal (NEXT_PUBLIC_BDPM_DEMO=1) memakai data contoh; selain itu API asli. */
export function getBdpmApi(): BdpmApi {
  return (cached ??= isDemoMode() ? createDemoApi() : createHttpApi());
}
