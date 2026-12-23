"use client";

import { useEffect, useState } from "react";
import { EditIcon, TrashIcon } from "@/components/bdpm/nav-icons";
import { isOk } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { errorMessage } from "@/lib/bdpm/messages";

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
