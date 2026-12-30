import { HOME_PATH } from "./nav";
import { createBrowserClient } from "@/lib/supabase/browser";
import { DEMO_SESSION_NAME, isDemoMode } from "./demo-mode";

export type Session = {
  name: string;
  identifier: string;
};

export function sessionFromUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): Session {
  const email = user.email ?? "";
  const meta = user.user_metadata ?? {};
  // Akun Super App login lewat Google: nama ada di full_name / name.
  const metaName = [meta.display_name, meta.full_name, meta.name].find((v) => typeof v === "string" && v.trim().length > 0);
  let name = "Pengguna";

  if (typeof metaName === "string" && metaName.trim().length > 0) {
    name = metaName.trim();
  } else if (email.length > 0) {
    name = email;
  }

  return { name, identifier: email };
}

/** Where to go after login: the `next` query value if it is a same-origin path, else /bdpm. */
export function safeNext(raw: string | null | undefined): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return HOME_PATH;
  if (/[\u0000-\u001f]/.test(raw)) return HOME_PATH;
  return raw === "/login" || raw.startsWith("/login?") ? HOME_PATH : raw;
}

export type SignInFailure = "invalid" | "network" | "config" | "unknown";

/** Pesan untuk ?error= dari /auth/callback. */
export function callbackErrorMessage(code: string | null): string | null {
  switch (code) {
    case null:
    case "":
      return null;
    case "bukan-anggota":
      return "Akun Google ini belum terdaftar sebagai anggota tim Corporate Development. Minta admin mendaftarkan email kamu.";
    case "google-gagal":
      return "Login Google gagal atau dibatalkan. Coba lagi.";
    default:
      return "Gagal masuk. Coba lagi.";
  }
}

export type SignInResult = { ok: true } | { ok: false; reason: SignInFailure };

export function signInMessage(reason: SignInFailure): string {
  switch (reason) {
    case "invalid":
      return "Email atau kata sandi salah.";
    case "network":
      return "Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.";
    case "config":
      return "Konfigurasi login belum lengkap. Hubungi admin.";
    case "unknown":
      return "Gagal masuk. Coba lagi sebentar lagi.";
  }
}

export interface BdpmAuth {
  getSession(): Promise<Session | null>;
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Masuk dengan akun Google yang sama dengan Super App; browser dialihkan ke Google. */
  signInWithGoogle(next: string): Promise<SignInResult>;
  signOut(): Promise<void>;
  onChange(listener: (session: Session | null) => void): () => void;
}

export interface SupabaseAuthLike {
  auth: {
    getUser(): Promise<{
      data: {
        user: {
          email?: string | null;
          user_metadata?: Record<string, unknown> | null;
        } | null;
      };
      error?: unknown;
    }>;
    signInWithPassword(c: { email: string; password: string }): Promise<{
      data: unknown;
      error: {
        message?: string;
        status?: number;
        code?: string;
        name?: string;
      } | null;
    }>;
    signInWithOAuth?(c: { provider: "google"; options?: { redirectTo?: string } }): Promise<{
      data: unknown;
      error: { message?: string } | null;
    }>;
    signOut(): Promise<unknown>;
    onAuthStateChange(
      cb: (
        event: string,
        session: {
          user: {
            email?: string | null;
            user_metadata?: Record<string, unknown> | null;
          };
        } | null
      ) => void
    ): {
      data: {
        subscription: {
          unsubscribe(): void;
        };
      };
    };
  };
}

export function createSupabaseAuth(
  getClient: () => SupabaseAuthLike
): BdpmAuth {
  const safeGetClient = (): SupabaseAuthLike | null => {
    try {
      return getClient();
    } catch {
      return null;
    }
  };

  return {
    async getSession() {
      const client = safeGetClient();
      if (!client) return null;
      try {
        const { data, error } = await client.auth.getUser();
        if (error || !data?.user) return null;
        return sessionFromUser(data.user);
      } catch {
        return null;
      }
    },

    async signIn(email: string, password: string): Promise<SignInResult> {
      const client = safeGetClient();
      if (!client) {
        return { ok: false, reason: "config" };
      }

      const trimmedEmail = email.trim();

      try {
        const { error } = await client.auth.signInWithPassword({
          email: trimmedEmail,
          password
        });

        if (!error) {
          return { ok: true };
        }

        const status = error.status;
        const code = error.code;
        const name = error.name;
        const msg = error.message ?? "";

        const isInvalid =
          status === 400 ||
          status === 401 ||
          status === 422 ||
          code === "invalid_credentials" ||
          /invalid login credentials/i.test(msg);

        if (isInvalid) {
          return { ok: false, reason: "invalid" };
        }

        const isNetwork =
          name === "AuthRetryableFetchError" ||
          status === 0 ||
          /fetch|network/i.test(msg);

        if (isNetwork) {
          return { ok: false, reason: "network" };
        }

        return { ok: false, reason: "unknown" };
      } catch {
        return { ok: false, reason: "network" };
      }
    },

    async signInWithGoogle(next: string): Promise<SignInResult> {
      const client = safeGetClient();
      if (!client?.auth.signInWithOAuth || typeof window === "undefined") return { ok: false, reason: "config" };
      try {
        const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext(next))}`;
        const { error } = await client.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
        return error ? { ok: false, reason: "unknown" } : { ok: true };
      } catch {
        return { ok: false, reason: "network" };
      }
    },

    async signOut() {
      const client = safeGetClient();
      if (!client) return;
      try {
        await client.auth.signOut();
      } catch {
        // ignore
      }
    },

    onChange(listener: (session: Session | null) => void) {
      const client = safeGetClient();
      if (!client) {
        return () => {};
      }

      try {
        const { data } = client.auth.onAuthStateChange((_event, session) => {
          if (!session?.user) {
            listener(null);
          } else {
            listener(sessionFromUser(session.user));
          }
        });

        return () => {
          try {
            data.subscription.unsubscribe();
          } catch {
            // ignore
          }
        };
      } catch {
        return () => {};
      }
    }
  };
}

/** Sesi contoh mode demo lokal; tidak menyentuh Supabase. */
export function createDemoAuth(): BdpmAuth {
  const session: Session = { name: DEMO_SESSION_NAME, identifier: "mode demo lokal" };
  return {
    async getSession() { return session; },
    async signIn() { return { ok: true }; },
    async signInWithGoogle() { return { ok: true }; },
    async signOut() { /* demo: tidak ada sesi asli yang diakhiri */ },
    onChange() { return () => {}; },
  };
}

let cachedAuth: BdpmAuth | null = null;

export function getBdpmAuth(): BdpmAuth {
  if (isDemoMode()) return (cachedAuth ??= createDemoAuth());
  return (cachedAuth ??= createSupabaseAuth(
    () => createBrowserClient() as unknown as SupabaseAuthLike,
  ));
}
