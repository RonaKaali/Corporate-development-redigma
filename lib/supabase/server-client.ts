import { createServerClient as createSupabaseServerClient } from "@supabase/ssr";
import type { SetAllCookies } from "@supabase/ssr";
import { readSupabasePublicEnv } from "./env";

export interface SupabaseCookieStore {
  getAll: () => { name: string; value: string }[];
  setAll: SetAllCookies;
}

/** Cookie-backed server client. Pass the request cookie store. */
export function createServerClientWithCookies(store: SupabaseCookieStore) {
  const { url, key } = readSupabasePublicEnv();
  return createSupabaseServerClient(url, key, {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(cookiesToSet, headers) {
        store.setAll(cookiesToSet, headers);
      },
    },
  });
}

export type ServerSupabaseClient = ReturnType<typeof createServerClientWithCookies>;
