import "server-only";
import { cookies } from "next/headers";
import { createServerClientWithCookies } from "./server-client";

export { createServerClientWithCookies } from "./server-client";
export type { ServerSupabaseClient, SupabaseCookieStore } from "./server-client";

/**
 * Server client for Server Components, Server Actions, and Route Handlers.
 * Session cookies are read and written through `next/headers`.
 * Server Components cannot set cookies; middleware or proxy refreshes the session.
 */
export async function createServerClient() {
  const cookieStore = await cookies();
  return createServerClientWithCookies({
    getAll() {
      return cookieStore.getAll();
    },
    setAll(cookiesToSet) {
      try {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      } catch {
        // Server Components cannot write cookies. The proxy or middleware
        // refreshes the session and applies the cache headers.
      }
    },
  });
}
