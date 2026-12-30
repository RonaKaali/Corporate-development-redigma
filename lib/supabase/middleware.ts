import { NextResponse, type NextRequest } from "next/server";
import { AuthUnavailableError, isAuthOutage, withAuthTimeout } from "@/lib/auth/outage";
import { createServerClientWithCookies } from "./server-client";

/**
 * Refresh the cookie session for Next.js middleware or `proxy.ts`.
 * Does not redirect. Auth routing belongs in a follow-up.
 *
 * Return this response as-is. Rebuilding it drops the refreshed cookies.
 */
export async function refreshSession(request: NextRequest): Promise<{ response: NextResponse; userId: string | null }> {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClientWithCookies({
    getAll() {
      return request.cookies.getAll();
    },
    setAll(cookiesToSet, headers) {
      cookiesToSet.forEach(({ name, value }) => {
        request.cookies.set(name, value);
      });
      supabaseResponse = NextResponse.next({ request });
      cookiesToSet.forEach(({ name, value, options }) => {
        supabaseResponse.cookies.set(name, value, options);
      });
      Object.entries(headers).forEach(([header, value]) => {
        supabaseResponse.headers.set(header, value);
      });
    },
  });

  const { data, error } = await withAuthTimeout(supabase.auth.getClaims());
  if (isAuthOutage(error)) throw new AuthUnavailableError();
  const sub = data?.claims?.sub;
  const userId = !error && typeof sub === "string" && sub.length > 0 ? sub : null;
  return { response: supabaseResponse, userId };
}

export async function updateSession(request: NextRequest) {
  const { response } = await refreshSession(request);
  return response;
}
