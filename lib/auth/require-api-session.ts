import "server-only";
import { createServerClient } from "@/lib/supabase/server";

export interface ApiSession {
  userId: string;
}

/** Cookie session for API routes. A request without `auth.getClaims()` is rejected (401). */
export async function requireApiSession(): Promise<ApiSession> {
  const supabase = await createServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string" || userId.length === 0) {
    throw new ApiAuthError();
  }
  return { userId };
}

export class ApiAuthError extends Error {
  readonly status = "unauthorized" as const;

  constructor() {
    super("Authentication required.");
    this.name = "ApiAuthError";
  }
}
