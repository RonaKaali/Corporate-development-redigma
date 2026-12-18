import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseSupabasePublicEnv, readSupabasePublicEnv } from "./env";

const PROJECT_URL = "https://example.supabase.co";
const ANON = jwt({ role: "anon" });
const PUBLISHABLE = "sb_publishable_abcdefghijklmnopqrst";

const ORIGINAL_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ORIGINAL_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const ORIGINAL_PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

afterEach(() => {
  restore("NEXT_PUBLIC_SUPABASE_URL", ORIGINAL_URL);
  restore("NEXT_PUBLIC_SUPABASE_ANON_KEY", ORIGINAL_ANON);
  restore("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", ORIGINAL_PUBLISHABLE);
});

describe("parseSupabasePublicEnv", () => {
  it("accepts an https URL with a legacy anon JWT", () => {
    expect(parseSupabasePublicEnv({ url: PROJECT_URL, anonKey: ANON, publishableKey: undefined })).toEqual({
      url: PROJECT_URL,
      key: ANON,
    });
  });

  it("accepts a publishable key and a local http URL", () => {
    const url = "http://127.0.0.1:54321";
    expect(
      parseSupabasePublicEnv({ url, anonKey: undefined, publishableKey: `  ${PUBLISHABLE}  ` }),
    ).toEqual({ url, key: PUBLISHABLE });
  });

  it("fails when the URL is missing", () => {
    expect(() =>
      parseSupabasePublicEnv({ url: "  ", anonKey: ANON, publishableKey: undefined }),
    ).toThrow(/Missing NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("fails when the URL is malformed", () => {
    expect(() =>
      parseSupabasePublicEnv({ url: "not a url", anonKey: ANON, publishableKey: undefined }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL is malformed/);
  });

  it("rejects non-https URLs that are not localhost", () => {
    expect(() =>
      parseSupabasePublicEnv({
        url: "http://example.supabase.co",
        anonKey: ANON,
        publishableKey: undefined,
      }),
    ).toThrow(/must use https/);
    expect(() =>
      parseSupabasePublicEnv({ url: "ftp://example.com/db", anonKey: ANON, publishableKey: undefined }),
    ).toThrow(/malformed/);
  });

  it("fails when both public keys are missing", () => {
    expect(() => parseSupabasePublicEnv({ url: PROJECT_URL, anonKey: "", publishableKey: undefined })).toThrow(
      /Missing NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("fails when anon and publishable keys disagree", () => {
    expect(() =>
      parseSupabasePublicEnv({ url: PROJECT_URL, anonKey: ANON, publishableKey: PUBLISHABLE }),
    ).toThrow(/Set only one of/);
  });

  it("refuses a service_role JWT and a secret key without echoing the secret", () => {
    const serviceRole = jwt({ role: "service_role" });
    expect(() =>
      parseSupabasePublicEnv({ url: PROJECT_URL, anonKey: serviceRole, publishableKey: undefined }),
    ).toThrow(/service_role/);
    const secret = "sb_secret_abcdefghijklmnopqrst";
    let message = "";
    try {
      parseSupabasePublicEnv({ url: PROJECT_URL, anonKey: undefined, publishableKey: secret });
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }
    expect(message).toMatch(/secret key/);
    expect(message).not.toContain(secret);
    expect(message).not.toContain(serviceRole);
  });

  it("rejects a malformed key", () => {
    expect(() =>
      parseSupabasePublicEnv({ url: PROJECT_URL, anonKey: "anon", publishableKey: undefined }),
    ).toThrow(/malformed/);
    expect(() =>
      parseSupabasePublicEnv({ url: PROJECT_URL, anonKey: jwt({ role: "authenticated" }), publishableKey: undefined }),
    ).toThrow(/malformed/);
    expect(() =>
      parseSupabasePublicEnv({
        url: PROJECT_URL,
        anonKey: undefined,
        publishableKey: "sb_publishable_short",
      }),
    ).toThrow(/malformed/);
  });
});

describe("readSupabasePublicEnv", () => {
  it("reads only the public URL and key from process.env", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = PROJECT_URL;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    expect(readSupabasePublicEnv()).toEqual({ url: PROJECT_URL, key: ANON });

    const source = readFileSync(new URL("./env.ts", import.meta.url), "utf8");
    expect(source).toContain("process.env.NEXT_PUBLIC_SUPABASE_URL");
    expect(source).toContain("process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY");
    expect(source).toContain("process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(source).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(source).not.toContain("process.env[");
  });
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

function jwt(payload: { role: string }): string {
  return `${encode({ alg: "none", typ: "JWT" })}.${encode(payload)}.sig`;
}

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
