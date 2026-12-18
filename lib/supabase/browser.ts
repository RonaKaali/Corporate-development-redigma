import { createBrowserClient as createSupabaseBrowserClient } from "@supabase/ssr";
import { readSupabasePublicEnv } from "./env";

export function createBrowserClient() {
  const { url, key } = readSupabasePublicEnv();
  return createSupabaseBrowserClient(url, key);
}

export type BrowserSupabaseClient = ReturnType<typeof createBrowserClient>;
