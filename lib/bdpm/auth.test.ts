/**
 * @vitest-environment node
 */
import { describe, it, expect, vi } from "vitest";
import {
  sessionFromUser,
  signInMessage,
  createSupabaseAuth,
  safeNext,
  SupabaseAuthLike
} from "./auth";
import { createMockAuth } from "./testing/mock-auth";

describe("auth utils", () => {
  it("sessionFromUser formats correctly", () => {
    expect(
      sessionFromUser({
        email: "test@example.com",
        user_metadata: { display_name: "Budi Santoso" }
      })
    ).toEqual({ name: "Budi Santoso", identifier: "test@example.com" });

    expect(
      sessionFromUser({
        email: "test@example.com",
        user_metadata: { display_name: "   " }
      })
    ).toEqual({ name: "test@example.com", identifier: "test@example.com" });

    expect(
      sessionFromUser({
        email: "test@example.com",
        user_metadata: null
      })
    ).toEqual({ name: "test@example.com", identifier: "test@example.com" });

    expect(
      sessionFromUser({
        email: null,
        user_metadata: null
      })
    ).toEqual({ name: "Pengguna", identifier: "" });
  });

  it("signInMessage covers all reasons", () => {
    expect(signInMessage("invalid")).toBe("Email atau kata sandi salah.");
    expect(signInMessage("network")).toContain("terhubung");
    expect(signInMessage("config")).toContain("Konfigurasi");
    expect(signInMessage("unknown")).toContain("Gagal");
  });
});

describe("createSupabaseAuth", () => {
  it("handles getClient throwing (config error)", async () => {
    const auth = createSupabaseAuth(() => {
      throw new Error("Missing env");
    });

    expect(await auth.getSession()).toBeNull();
    expect(await auth.signIn("a@b.com", "pass")).toEqual({
      ok: false,
      reason: "config"
    });
    await auth.signOut();
    const unsub = auth.onChange(() => {});
    expect(typeof unsub).toBe("function");
    unsub();
  });

  it("handles successful sign in and getSession", async () => {
    const fakeClient: SupabaseAuthLike = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { email: "user@test.com", user_metadata: { display_name: "Admin" } } }
        }),
        signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: null }),
        signOut: vi.fn().mockResolvedValue({}),
        onAuthStateChange: vi.fn().mockReturnValue({
          data: { subscription: { unsubscribe: vi.fn() } }
        })
      }
    };

    const auth = createSupabaseAuth(() => fakeClient);

    const res = await auth.signIn("user@test.com", "secret");
    expect(res).toEqual({ ok: true });

    const session = await auth.getSession();
    expect(session).toEqual({ name: "Admin", identifier: "user@test.com" });

    await auth.signOut();
    expect(fakeClient.auth.signOut).toHaveBeenCalled();

    const listener = vi.fn();
    const unsub = auth.onChange(listener);
    expect(typeof unsub).toBe("function");
    unsub();
  });

  it("handles various sign in errors", async () => {
    const createFake = (error: unknown) => ({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
        signInWithPassword: vi.fn().mockResolvedValue({ data: null, error }),
        signOut: vi.fn(),
        onAuthStateChange: vi.fn()
      }
    });

    // Invalid (status 400)
    let auth = createSupabaseAuth(() => createFake({ status: 400, message: "bad" }));
    expect(await auth.signIn("a@b.com", "p")).toEqual({ ok: false, reason: "invalid" });

    // Invalid (invalid_credentials code)
    auth = createSupabaseAuth(() => createFake({ code: "invalid_credentials" }));
    expect(await auth.signIn("a@b.com", "p")).toEqual({ ok: false, reason: "invalid" });

    // Network (AuthRetryableFetchError)
    auth = createSupabaseAuth(() => createFake({ name: "AuthRetryableFetchError" }));
    expect(await auth.signIn("a@b.com", "p")).toEqual({ ok: false, reason: "network" });

    // Network (thrown TypeError)
    auth = createSupabaseAuth(() => ({
      auth: {
        getUser: vi.fn(),
        signInWithPassword: vi.fn().mockRejectedValue(new TypeError("fetch failed")),
        signOut: vi.fn(),
        onAuthStateChange: vi.fn()
      }
    }));
    expect(await auth.signIn("a@b.com", "p")).toEqual({ ok: false, reason: "network" });

    // Unknown (status 500)
    auth = createSupabaseAuth(() => createFake({ status: 500, message: "server error" }));
    expect(await auth.signIn("a@b.com", "p")).toEqual({ ok: false, reason: "unknown" });
  });

  it("handles getSession when user is null or throws", async () => {
    const fakeClient: SupabaseAuthLike = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
        signInWithPassword: vi.fn(),
        signOut: vi.fn(),
        onAuthStateChange: vi.fn()
      }
    };
    let auth = createSupabaseAuth(() => fakeClient);
    expect(await auth.getSession()).toBeNull();

    const throwingClient: SupabaseAuthLike = {
      auth: {
        getUser: vi.fn().mockRejectedValue(new Error("fail")),
        signInWithPassword: vi.fn(),
        signOut: vi.fn(),
        onAuthStateChange: vi.fn()
      }
    };
    auth = createSupabaseAuth(() => throwingClient);
    expect(await auth.getSession()).toBeNull();
  });
});

describe("createMockAuth", () => {
  it("validates empty email/password, wrong password 'salah', and network 'offline'", async () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k)
    };

    const auth = createMockAuth(mockStorage);

    expect(await auth.signIn("", "pass")).toEqual({ ok: false, reason: "invalid" });
    expect(await auth.signIn("user@test.com", "")).toEqual({ ok: false, reason: "invalid" });
    expect(await auth.signIn("user@test.com", "salah")).toEqual({ ok: false, reason: "invalid" });
    expect(await auth.signIn("user@test.com", "offline")).toEqual({ ok: false, reason: "network" });
  });

  it("persists session and handles getSession, signOut, and onChange", async () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k)
    };

    const auth = createMockAuth(mockStorage);
    expect(await auth.getSession()).toBeNull();

    const listener = vi.fn();
    const unsub = auth.onChange(listener);

    const res = await auth.signIn("joko@example.com", "password");
    expect(res).toEqual({ ok: true });
    expect(listener).toHaveBeenCalledWith({ name: "Joko", identifier: "joko@example.com" });

    const sess = await auth.getSession();
    expect(sess).toEqual({ name: "Joko", identifier: "joko@example.com" });

    await auth.signOut();
    expect(listener).toHaveBeenCalledWith(null);
    expect(await auth.getSession()).toBeNull();

    unsub();
  });

  it("handles null storage gracefully", async () => {
    const auth = createMockAuth(null);
    expect(await auth.getSession()).toBeNull();
    const res = await auth.signIn("a@b.com", "pass");
    expect(res).toEqual({ ok: true });
    expect(await auth.getSession()).toBeNull();
    await auth.signOut();
  });
});

describe("safeNext", () => {
  it("keeps same-origin paths and rejects everything else", () => {
    expect(safeNext("/bdpm/pipeline")).toBe("/bdpm/pipeline");
    expect(safeNext("/bdpm/ide/abc?x=1")).toBe("/bdpm/ide/abc?x=1");
    expect(safeNext(null)).toBe("/bdpm/tugasku");
    expect(safeNext("")).toBe("/bdpm/tugasku");
    expect(safeNext("https://evil.example")).toBe("/bdpm/tugasku");
    expect(safeNext("//evil.example")).toBe("/bdpm/tugasku");
    expect(safeNext("/\\evil.example")).toBe("/bdpm/tugasku");
    expect(safeNext("/login")).toBe("/bdpm/tugasku");
  });
});

describe("login Google", () => {
  it("nama sesi dari full_name akun Google", async () => {
    const { sessionFromUser } = await import("./auth");
    expect(sessionFromUser({ email: "a@b.c", user_metadata: { full_name: "Ahmad Rona" } }).name).toBe("Ahmad Rona");
  });

  it("pesan error callback", async () => {
    const { callbackErrorMessage } = await import("./auth");
    expect(callbackErrorMessage(null)).toBeNull();
    expect(callbackErrorMessage("bukan-anggota")).toContain("belum terdaftar");
    expect(callbackErrorMessage("google-gagal")).toContain("Google");
  });
});
