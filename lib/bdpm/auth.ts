import { createBrowserClient } from "@/lib/supabase/browser";

export type Session = {
  name: string;
  identifier: string;
};

export function sessionFromUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): Session {
  const email = user.email ?? "";
  const metaName = user.user_metadata?.display_name;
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
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/bdpm";
  if (/[\u0000-\u001f]/.test(raw)) return "/bdpm";
  return raw === "/login" || raw.startsWith("/login?") ? "/bdpm" : raw;
}

export type SignInFailure = "invalid" | "network" | "config" | "unknown";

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

export function createMockAuth(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null
): BdpmAuth {
  const STORAGE_KEY = "bdpm-mock-session";
  const listeners = new Set<(session: Session | null) => void>();

  const getStoredEmail = (): string | null => {
    if (!storage) return null;
    try {
      const val = storage.getItem(STORAGE_KEY);
      if (!val) return null;
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed.email === "string") {
        return parsed.email;
      }
    } catch {
      // ignore
    }
    return null;
  };

  const makeMockSession = (email: string): Session => {
    const parts = email.split("@");
    let local = parts[0] || email;
    if (local.length > 0) {
      local = local.charAt(0).toUpperCase() + local.slice(1);
    }
    return { name: local, identifier: email };
  };

  const notify = (sess: Session | null) => {
    for (const l of listeners) {
      try {
        l(sess);
      } catch {
        // ignore
      }
    }
  };

  return {
    async getSession() {
      const email = getStoredEmail();
      if (!email) return null;
      return makeMockSession(email);
    },

    async signIn(email: string, password: string): Promise<SignInResult> {
      const trimmed = email.trim();
      if (!trimmed || !password) {
        return { ok: false, reason: "invalid" };
      }
      if (password === "salah") {
        return { ok: false, reason: "invalid" };
      }
      if (password === "offline") {
        return { ok: false, reason: "network" };
      }

      const sess = makeMockSession(trimmed);
      if (storage) {
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify({ email: trimmed }));
        } catch {
          // ignore
        }
      }
      notify(sess);
      return { ok: true };
    },

    async signOut() {
      if (storage) {
        try {
          storage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      notify(null);
    },

    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}

let cachedAuth: BdpmAuth | null = null;

export function getBdpmAuth(): BdpmAuth {
  if (cachedAuth) return cachedAuth;

  if (process.env.NEXT_PUBLIC_BDPM_MOCK === "1") {
    cachedAuth = createMockAuth(
      typeof window === "undefined" ? null : window.localStorage
    );
  } else {
    cachedAuth = createSupabaseAuth(
      () => createBrowserClient() as unknown as SupabaseAuthLike
    );
  }

  return cachedAuth;
}
