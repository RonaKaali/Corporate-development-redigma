"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Field, FormError } from "@/components/bdpm/common";
import { isOk } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { errorMessage } from "@/lib/bdpm/messages";
import { memberShortName } from "@/lib/bdpm/people";
import { saveIdeaSafely } from "@/lib/bdpm/safe-save";
import { FUTURE_UPDATE, newEntryId, normalizeWorkplan, todayWib, updateExtras } from "@/lib/bdpm/workplan";
import type { IdeaSummary } from "@/lib/bdpm/types";

/** Jendela cepat "Tulis update progres" — langsung dari dashboard, tanpa buka detail proyek. */
export function QuickUpdateDialog({
  idea,
  onClose,
  onSaved,
}: {
  idea: IdeaSummary;
  onClose: () => void;
  onSaved: () => void;
}) {
  const api = getBdpmApi();
  const [on, setOn] = useState(todayWib());
  const [note, setNote] = useState("");
  const [next, setNext] = useState("");
  const [blocker, setBlocker] = useState("");
  const [by, setBy] = useState("");
  const [progress, setProgress] = useState(idea.progressPct == null ? "" : String(idea.progressPct));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void api.me().then((res) => {
      if (alive && isOk(res)) setBy((current) => current || memberShortName(res.actor));
    });
    return () => {
      alive = false;
    };
  }, [api]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!note.trim()) {
      setError("Tulis isi update dulu.");
      return;
    }
    if (on > todayWib()) {
      setError(FUTURE_UPDATE);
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
      const entry = { id: newEntryId("update"), on, note: note.trim(), by: by.trim() || "—", ...updateExtras(next, blocker) };
      const res = await saveIdeaSafely(api, idea.id, (fresh) => {
        const wp = normalizeWorkplan(fresh.workplan);
        return {
          workplan: { ...wp, updates: [...wp.updates, entry] },
          ...(pct !== (idea.progressPct ?? null) ? { progressPct: pct === null ? null : Math.round(pct) } : {}),
        };
      });
      if (isOk(res)) onSaved();
      else setError(res.status === "forbidden" ? "Kamu tidak punya akses mengubah proyek ini." : `Belum tersimpan: ${errorMessage(res)}`);
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/45 p-4" onClick={() => !busy && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-update-title"
        onSubmit={submit}
        noValidate
        className="flex w-full max-w-lg flex-col gap-3 rounded-2xl bg-white p-5 text-left shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 id="quick-update-title" className="text-base font-bold text-slate-900">Tulis update progres</h2>
          <p className="text-sm text-muted-foreground break-words">{idea.title}</p>
        </div>
        <FormError message={error} />
        <Field label="Apa yang selesai / berubah?" id="qu-note">
          <textarea id="qu-note" className="field-input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus placeholder="cth. Halaman checkout selesai, tinggal uji ke user" />
        </Field>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field label="Berikutnya (opsional)" id="qu-next">
            <input id="qu-next" className="field-input" value={next} onChange={(e) => setNext(e.target.value)} placeholder="cth. Uji ke 3 user" />
          </Field>
          <Field label="Kendala (opsional)" id="qu-blocker">
            <input id="qu-blocker" className="field-input" value={blocker} onChange={(e) => setBlocker(e.target.value)} placeholder="cth. Menunggu akses data" />
          </Field>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <Field label="Tanggal" id="qu-on">
            <input id="qu-on" type="date" max={todayWib()} className="field-input" value={on} onChange={(e) => setOn(e.target.value)} />
          </Field>
          <Field label="Oleh" id="qu-by">
            <input id="qu-by" className="field-input" value={by} onChange={(e) => setBy(e.target.value)} />
          </Field>
          <Field label="Progress %" id="qu-progress">
            <input id="qu-progress" type="number" min={0} max={100} className="field-input" value={progress} onChange={(e) => setProgress(e.target.value)} placeholder="0–100" />
          </Field>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-line" onClick={onClose} disabled={busy}>Batal</button>
          <button type="submit" className="btn-yellow" disabled={busy || !note.trim() || !on}>
            {busy ? "Menyimpan..." : "Simpan update"}
          </button>
        </div>
      </form>
    </div>
  );
}
