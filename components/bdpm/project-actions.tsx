"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Field, FormError } from "@/components/bdpm/common";
import { EditIcon, TrashIcon } from "@/components/bdpm/nav-icons";
import { isOk } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { errorMessage } from "@/lib/bdpm/messages";
import { PRIORITY_LABELS } from "@/lib/bdpm/labels";
import type { IdeaDetail, Member, ProjectPriority } from "@/lib/bdpm/types";

/** Tombol Hapus: klik "Hapus" → jendela konfirmasi "Ya, hapus permanen". */
export function DeleteProjectButton({
  ideaId,
  title,
  onDeleted,
  compact = false,
}: {
  ideaId: string;
  title: string;
  onDeleted: () => void;
  compact?: boolean;
}) {
  const api = getBdpmApi();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!asking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setAsking(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking, busy]);

  async function confirmDelete() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.deleteIdea(ideaId);
      if (isOk(res)) {
        onDeleted();
        return;
      }
      setError(res.status === "forbidden" ? "Hanya atasan yang boleh menghapus proyek." : errorMessage(res));
    } catch {
      setError("Gagal menghapus: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  const trigger = (
    <button
      type="button"
      className="btn-danger"
      onClick={() => setAsking((v) => !v)}
      aria-label={`Hapus proyek ${title}`}
      aria-expanded={asking}
      title="Hapus proyek"
    >
      <TrashIcon />
      {compact ? null : "Hapus"}
    </button>
  );

  if (!asking) return trigger;

  return (
    <>
      {trigger}
      <div
        className="fixed inset-0 z-50 grid place-items-center bg-slate-900/45 p-4"
        onClick={() => !busy && setAsking(false)}
      >
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={`hapus-${ideaId}`}
          className="w-full max-w-md rounded-2xl bg-white p-5 text-left whitespace-normal shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 id={`hapus-${ideaId}`} className="text-base font-bold text-slate-900">Hapus proyek?</h2>
          <p className="mt-2 text-sm text-slate-600">
            <strong className="break-words text-slate-900">{title}</strong> akan dihapus beserta semua isinya: rencana kerja,
            laporan weekly, keputusan, biaya, dan riwayat tahap. <strong>Tidak bisa dikembalikan.</strong>
          </p>
          {error ? <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-line" onClick={() => setAsking(false)} disabled={busy} autoFocus>
              Batal
            </button>
            <button type="button" className="btn-danger is-solid" onClick={confirmDelete} disabled={busy}>
              {busy ? "Menghapus..." : "Ya, hapus permanen"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

export function EditProjectButton({ onClick, compact = false }: { onClick: () => void; compact?: boolean }) {
  return (
    <button type="button" className="btn-line" onClick={onClick} aria-label="Edit proyek" title="Edit proyek">
      <EditIcon />
      {compact ? null : "Edit"}
    </button>
  );
}

/** Form edit data utama proyek: nama, ringkasan, PIC, PM, tanggal, progress, prioritas. */
export function EditProjectForm({
  idea,
  members,
  onSaved,
  onCancel,
}: {
  idea: IdeaDetail;
  members: Member[];
  onSaved: () => void;
  onCancel: () => void;
}) {
  const api = getBdpmApi();
  const [title, setTitle] = useState(idea.title);
  const [summary, setSummary] = useState(idea.summary);
  const [picName, setPicName] = useState(idea.picName ?? "");
  const [pmId, setPmId] = useState(idea.pmId ?? "");
  const [startsOn, setStartsOn] = useState(idea.startsOn ?? "");
  const [targetOn, setTargetOn] = useState(idea.targetOn ?? "");
  const [progress, setProgress] = useState(idea.progressPct == null ? "" : String(idea.progressPct));
  const [priority, setPriority] = useState<ProjectPriority | "">(idea.priority ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pmOptions = members.filter((m) => m.roles.includes("pm"));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Nama proyek wajib diisi.");
      return;
    }
    const pct = progress.trim() === "" ? null : Number(progress);
    if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) {
      setError("Progress harus angka 0 sampai 100.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.updateIdea(idea.id, {
        title: title.trim(),
        summary: summary.trim(),
        picName: picName.trim() || null,
        pmId: pmId || null,
        startsOn: startsOn || null,
        targetOn: targetOn || null,
        progressPct: pct === null ? null : Math.round(pct),
        priority: priority || null,
      });
      if (isOk(res)) onSaved();
      else setError(`Belum tersimpan: ${errorMessage(res)}`);
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-w-0 flex-col gap-3" aria-label="Edit proyek">
      <FormError message={error} />
      <Field label="Nama proyek" id="edit-title">
        <input id="edit-title" className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Ringkasan" id="edit-summary">
        <textarea id="edit-summary" className="field-input" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </Field>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <Field label="PIC (nama, pisah & atau koma)" id="edit-pic">
          <input id="edit-pic" className="field-input" value={picName} onChange={(e) => setPicName(e.target.value)} placeholder="cth. Hilal & Mojo" />
        </Field>
        <Field label="PM di sistem" id="edit-pm">
          <select id="edit-pm" className="field-input" value={pmId} onChange={(e) => setPmId(e.target.value)}>
            <option value="">Belum ditunjuk</option>
            {pmOptions.map((m) => (
              <option key={m.userId} value={m.userId}>{m.displayName}</option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal mulai" id="edit-starts">
          <input id="edit-starts" type="date" className="field-input" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </Field>
        <Field label="Tanggal target" id="edit-target">
          <input id="edit-target" type="date" className="field-input" value={targetOn} onChange={(e) => setTargetOn(e.target.value)} />
        </Field>
        <Field label="Progress %" id="edit-progress">
          <input id="edit-progress" type="number" min={0} max={100} className="field-input" value={progress} onChange={(e) => setProgress(e.target.value)} placeholder="0–100" />
        </Field>
        <Field label="Prioritas" id="edit-priority">
          <select id="edit-priority" className="field-input" value={priority} onChange={(e) => setPriority(e.target.value as ProjectPriority | "")}>
            <option value="">Belum ditentukan</option>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-yellow" disabled={busy}>
          {busy ? "Menyimpan..." : "Simpan perubahan"}
        </button>
        <button type="button" className="btn-line" onClick={onCancel} disabled={busy}>
          Batal
        </button>
      </div>
    </form>
  );
}
