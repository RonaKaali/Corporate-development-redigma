export interface SupabasePublicEnv {
  url: string;
  key: string;
}

export interface SupabasePublicEnvInput {
  url: string | undefined;
  anonKey: string | undefined;
  publishableKey: string | undefined;
}

const URL_ENV = "NEXT_PUBLIC_SUPABASE_URL";
const ANON_ENV = "NEXT_PUBLIC_SUPABASE_ANON_KEY";
const PUBLISHABLE_ENV = "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY";

/**
 * Read the public Supabase URL and anon or publishable key.
 * Property access is direct so Next.js can inline NEXT_PUBLIC_* values.
 */
export function readSupabasePublicEnv(): SupabasePublicEnv {
  return parseSupabasePublicEnv({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

export function parseSupabasePublicEnv(input: SupabasePublicEnvInput): SupabasePublicEnv {
  const url = input.url?.trim() ?? "";
  const anonKey = input.anonKey?.trim() ?? "";
  const publishableKey = input.publishableKey?.trim() ?? "";

  if (!url) {
    throw new Error(
      `Missing ${URL_ENV}. Set the Supabase project URL before creating a client.`,
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${URL_ENV} is malformed. Expected an http(s) URL.`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`${URL_ENV} is malformed. Expected an http(s) URL.`);
  }

  if (parsed.protocol === "http:" && !isLocalHost(parsed.hostname)) {
    throw new Error(
      `${URL_ENV} must use https. http is only allowed for localhost.`,
    );
  }

  if (anonKey && publishableKey && anonKey !== publishableKey) {
    throw new Error(
      `Set only one of ${ANON_ENV} or ${PUBLISHABLE_ENV}.`,
    );
  }

  const key = publishableKey || anonKey;
  if (!key) {
    throw new Error(
      `Missing ${ANON_ENV} or ${PUBLISHABLE_ENV}. Set the anon or publishable key. Do not use the service_role key.`,
    );
  }

  assertPublicKey(key);
  return { url, key };
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function assertPublicKey(key: string): void {
  if (key.startsWith("sb_secret_")) {
    throw new Error(
      "Refusing to use a secret key. This app accepts only the anon or publishable key.",
    );
  }

  if (key.startsWith("sb_publishable_")) {
    if (!/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key)) {
      throw new Error(
        "Supabase key is malformed. Expected a publishable key (sb_publishable_...) or a legacy anon JWT.",
      );
    }
    return;
  }

  const parts = key.split(".");
  if (parts.length !== 3 || parts.some((part) => part.length === 0) || key.length > 8192) {
    throw new Error(
      "Supabase key is malformed. Expected a publishable key (sb_publishable_...) or a legacy anon JWT.",
    );
  }

  const role = readJwtRole(parts[1] ?? "");
  if (role === "service_role") {
    throw new Error(
      "Refusing to use a service_role key. This app accepts only the anon or publishable key.",
    );
  }
  if (role !== "anon") {
    throw new Error(
      "Supabase key is malformed. Expected a publishable key (sb_publishable_...) or a legacy anon JWT.",
    );
  }
}

function readJwtRole(segment: string): string | null {
  try {
    const json = decodeBase64Url(segment);
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== "object" || parsed === null || !("role" in parsed)) return null;
    const role = parsed.role;
    return typeof role === "string" ? role : null;
  } catch {
    return null;
  }
}

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  return atob(padded);
}
