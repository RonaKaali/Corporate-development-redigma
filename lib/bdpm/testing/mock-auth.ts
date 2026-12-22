/** Test-only mock auth. Do not import from app runtime. */
import type { BdpmAuth, Session, SignInResult } from "../auth";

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

    async signInWithGoogle(): Promise<SignInResult> {
      return { ok: false, reason: "config" };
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
