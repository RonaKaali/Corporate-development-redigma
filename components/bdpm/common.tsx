"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { BdpmShell } from "@/components/bdpm/shell";
import { useSessionGate } from "@/components/bdpm/use-session";
import { ErrorState } from "@/components/bdpm/screen-state";
import { isOk, type ApiResult, type BdpmApi } from "@/lib/bdpm/api";
import type { Actor, ApiError, ApiOk, DashboardResponse, Member, RagColor, Stage } from "@/lib/bdpm/types";
import { RAG_LABELS, stageTitle } from "@/lib/bdpm/labels";
import { errorMessage, readErrorMessage } from "@/lib/bdpm/messages";

export function BdpmPage({
  title,
  children,
  back,
  subtitle,
  actions,
}: {
  title: string;
  back?: { href: string; label: string };
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const session = useSessionGate();

  if (!session) {
    return <p className="sr-only">Memuat sesi</p>;
  }

  return (
    <BdpmShell session={session}>
      <div className="page-canvas min-w-0 px-4 pt-5 pb-10 md:px-8 md:pt-7">
        <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            {back ? (
              <Link href={back.href} className="link mb-1 text-[13px]">
                ← {back.label}
              </Link>
            ) : (
              <p className="page-eyebrow">Corporate Development</p>
            )}
            <h1 className="page-title break-words">{title}</h1>
            {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
        <div className="mt-5 flex min-w-0 flex-col gap-5">{children}</div>
      </div>
    </BdpmShell>
  );
}

export type DashboardWithActor = DashboardResponse & { actor: Actor };

/** Data dashboard plus siapa yang membuka, supaya tombol mengikuti hak aksesnya. */
export async function dashboardWithActor(api: BdpmApi): Promise<ApiResult<DashboardWithActor>> {
  const [data, me] = await Promise.all([api.dashboard(), api.me()]);
  if (!isOk(data)) return data;
  if (!isOk(me)) return me;
  return { ...data, actor: me.actor };
}

export type LoadState<P> = { kind: "loading" } | { kind: "error"; error: ApiError } | { kind: "ok"; data: ApiOk<P> };

/** Loads once per `key`; `reload()` refetches. Stale responses are ignored. */
export function useLoad<P>(fn: () => Promise<ApiResult<P>>, key: string) {
  const [state, setState] = useState<LoadState<P>>({ kind: "loading" });
  const fnRef = useRef(fn);
  const seq = useRef(0);
  useEffect(() => {
    fnRef.current = fn;
  });

  const reload = useCallback(() => {
    const mine = ++seq.current;
    fnRef.current().then(
      (res) => {
        if (mine !== seq.current) return;
        setState(isOk(res) ? { kind: "ok", data: res } : { kind: "error", error: res });
      },
      () => {
        if (mine === seq.current) setState({ kind: "error", error: { status: "error" } });
      },
    );
  }, []);

  useEffect(() => {
    reload();
  }, [key, reload]);

  return { state, reload };
}

export function LoadView<P>({
  state,
  reload,
  skeletonRows = 3,
  children,
}: {
  state: LoadState<P>;
  reload: () => void;
  skeletonRows?: number;
  children: (data: ApiOk<P>) => ReactNode;
}) {
  if (state.kind === "loading") {
    return (
      <div aria-busy="true" aria-label="Memuat" className="flex flex-col gap-3">
        {Array.from({ length: skeletonRows }, (_, i) => (
          <div key={i} className="skeleton h-20 w-full" />
        ))}
      </div>
    );
  }
  if (state.kind === "error") {
    const notMember = state.error.status === "forbidden" && !state.error.reason;
    return <ErrorState title={notMember ? "Akun belum terdaftar" : "Gagal memuat"} description={readErrorMessage(state.error)} onRetry={reload} />;
  }
  return <>{children(state.data)}</>;
}

const STAGE_BADGE: Partial<Record<Stage, string>> = {
  perencanaan: "badge-proses",
  pelaksanaan: "badge-proses",
  pemantauan: "badge-proses",
  penutupan: "badge-proses",
  selesai: "badge-selesai",
  tidak_dilanjutkan: "badge-masalah",
};

export function StageBadge({ stage }: { stage: Stage }) {
  return <span className={`badge ${STAGE_BADGE[stage] ?? "badge-baru"}`}>{stageTitle(stage)}</span>;
}

const RAG_BADGE: Record<RagColor, string> = { hijau: "badge-selesai", kuning: "badge-proses", merah: "badge-masalah" };

export function RagBadge({ rag }: { rag: RagColor | null }) {
  if (!rag) return null;
  return <span className={`badge ${RAG_BADGE[rag]}`}>RAG {RAG_LABELS[rag]}</span>;
}

export function Field({
  label,
  id,
  children,
  hint,
  error,
}: {
  label: string;
  id: string;
  children: ReactNode;
  hint?: string;
  error?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="alert-error" role="alert">
      {message}
    </div>
  );
}

export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async <P,>(fn: () => Promise<ApiResult<P>>, onOk: (data: ApiOk<P>) => void) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      if (isOk(res)) onOk(res);
      else setError(errorMessage(res));
    } catch {
      setError(errorMessage({ status: "error" }));
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, error, run, setError };
}

export function SubmitButton({ busy, label, block = true }: { busy: boolean; label: string; block?: boolean }) {
  return (
    <button type="submit" className={`btn-yellow${block ? " btn-block" : ""}`} disabled={busy}>
      {busy ? (
        <>
          <span className="spinner" aria-hidden="true" />
          Menyimpan...
        </>
      ) : (
        label
      )}
    </button>
  );
}

/** Trimmed non-empty string, else null. */
export function filled(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Digits only, as integer rupiah. Empty -> null. */
export function parseRp(value: string): number | null {
  const digits = value.replace(/\D/g, "");
  return digits ? Number.parseInt(digits, 10) : null;
}

/** Like parseRp but keeps a leading minus (scope change cost impact may be a saving). */
export function parseSignedRp(value: string): number | null {
  const n = parseRp(value);
  return n !== null && value.trim().startsWith("-") ? -n : n;
}

export function memberName(id: string | null | undefined, members: Member[]): string {
  if (!id) return "-";
  return members.find((m) => m.userId === id)?.displayName ?? id;
}
