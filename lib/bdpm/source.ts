import type { BdpmApi } from "./api";
import { createHttpApi } from "./api";

let cached: BdpmApi | undefined;

export function getBdpmApi(): BdpmApi {
  return (cached ??= createHttpApi());
}
