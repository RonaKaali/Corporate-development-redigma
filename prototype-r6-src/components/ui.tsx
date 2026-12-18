"use client";

import type { ReactNode } from "react";
import { ErrorState } from "@/components/screen-state";
import { STEP_OF, PRD_STATUS_LABELS, RAG_LABELS, stageTitle } from "@/lib/rd/domain";
import { resetData, useStore } from "@/lib/rd/store";
import type { Db, PrdStatus, Rag, Stage } from "@/lib/rd/types";

/** Loading skeleton / error / ready gate around every screen. */
export function DbGate({ rows = 3, children }: { rows?: number; children: (db: Db) => ReactNode }) {
  const s = useStore();
  if (s.status === "loading") {
    return (
      <div aria-busy="true" aria-label="Memuat" className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="skeleton h-20 w-full" />
        ))}
      </div>
    );
  }
  if (s.status === "error") {
    return <ErrorState title="Gagal memuat data" description={`${s.message} Tekan Coba lagi untuk memulihkan data contoh.`} onRetry={resetData} />;
  }
  return <>{children(s.db)}</>;
}

export function Field({ label, id, children, hint, error }: { label: string; id: string; children: ReactNode; hint?: string; error?: string | null }) {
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

export function SubmitButton({ label, block = true, disabled }: { label: string; block?: boolean; disabled?: boolean }) {
  return (
    <button type="submit" className={`btn-yellow disabled:cursor-not-allowed disabled:!opacity-50${block ? " btn-block" : ""}`} disabled={disabled}>
      {label}
    </button>
  );
}

/** Multi-line input: the token set has no textarea class, so it reuses field-input with auto height. */
export const TEXTAREA = "field-input h-auto min-h-28 py-3 leading-relaxed";

export function CharCount({ value, max }: { value: string; max: number }) {
  return (
    <p className={`text-right text-xs ${value.length > max ? "text-danger" : "text-muted-foreground"}`}>
      {value.length}/{max}
    </p>
  );
}

export function StageBadge({ stage }: { stage: Stage }) {
  const cls = stage === "selesai" ? "badge-selesai" : stage === "tidak_dilanjutkan" ? "badge-masalah" : (STEP_OF[stage] ?? 9) <= 5 ? "badge-baru" : "badge-proses";
  return <span className={`badge ${cls}`}>{stageTitle(stage)}</span>;
}

export function PrdBadge({ status }: { status: PrdStatus }) {
  return <span className="badge badge-kirim">{PRD_STATUS_LABELS[status]}</span>;
}

const RAG_BADGE: Record<Rag, string> = { hijau: "badge-selesai", kuning: "badge-proses", merah: "badge-masalah" };
export function RagBadge({ rag }: { rag: Rag | null }) {
  if (!rag) return null;
  return <span className={`badge ${RAG_BADGE[rag]}`}>RAG {RAG_LABELS[rag]}</span>;
}

export function LateBadge({ late }: { late: boolean }) {
  return late ? <span className="badge badge-masalah">Terlambat</span> : null;
}

/** Progress bar: no token class exists, built from token colors. */
export function ProgressBar({ value, label }: { value: number; label?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2" title={label}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "Progress"}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <span className="w-9 text-right text-xs font-bold tabular-nums">{value}%</span>
    </div>
  );
}

export function formatRp(n: number | null): string {
  if (n === null) return "-";
  return `${n < 0 ? "-" : ""}Rp${Math.abs(n).toLocaleString("id-ID")}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export function formatDate(d: string): string {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  if (!y || !m || !day) return d;
  return `${day} ${MONTHS[m - 1]} ${y}`;
}

export function formatDateTime(iso: string): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return iso;
  const hh = String(t.getHours()).padStart(2, "0");
  const mm = String(t.getMinutes()).padStart(2, "0");
  return `${t.getDate()} ${MONTHS[t.getMonth()]} ${t.getFullYear()}, ${hh}.${mm}`;
}

export function Section({ title, children, actions, id }: { title: string; children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <section className="ocard min-w-0" aria-labelledby={id}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-base font-bold">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
