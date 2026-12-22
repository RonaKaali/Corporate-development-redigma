"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/bdpm/brand-logo";
import { useRedirectIfSignedIn } from "@/components/bdpm/use-session";
import { getBdpmAuth, safeNext, signInMessage } from "@/lib/bdpm/auth";

export function LoginScreen() {
  const router = useRouter();
  const canShow = useRedirectIfSignedIn();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!canShow) {
    return <p className="sr-only">Memuat sesi</p>;
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEmailError("");
    setPasswordError("");
    setAuthError("");

    let hasError = false;
    if (!email.trim()) {
      setEmailError("Email wajib diisi");
      hasError = true;
    }
    if (!password) {
      setPasswordError("Kata sandi wajib diisi");
      hasError = true;
    }

    if (hasError) {
      return;
    }

    setBusy(true);
    try {
      const result = await getBdpmAuth().signIn(email, password);
      if (result.ok) {
        router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
      } else {
        setAuthError(signInMessage(result.reason));
      }
    } catch {
      setAuthError(signInMessage("unknown"));
    } finally {
      setBusy(false);
    }
  };


  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="ocard w-full max-w-[400px]">
        <div className="mb-6 text-center">
          <BrandLogo className="mb-4" />
          <h1 className="text-[22px] font-extrabold tracking-tight">Masuk</h1>
          <p className="text-sm text-muted-foreground mt-1">Dashboard Corporate Development · pakai akun Super App</p>
        </div>

        {authError && (
          <div className="alert-error mb-4" role="alert">
            {authError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="email" className="field-label block mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(emailError)}
              className="field-input w-full"
            />
            {emailError && (
              <p className="mt-1 text-sm text-danger-foreground" role="alert">
                {emailError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="field-label block mb-1">
              Kata sandi
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(passwordError)}
              className="field-input w-full"
            />
            {passwordError && (
              <p className="mt-1 text-sm text-danger-foreground" role="alert">
                {passwordError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="btn-yellow btn-block flex items-center justify-center gap-2 mt-6"
          >
            {busy && <span className="spinner" />}
            {busy ? "Memproses..." : "Masuk"}
          </button>
        </form>
      </div>
    </main>
  );
}
