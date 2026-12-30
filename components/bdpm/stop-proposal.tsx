"use client";

import { useState } from "react";
import { FormError } from "@/components/bdpm/common";
import { isOk, type ApiResult } from "@/lib/bdpm/api";
import { errorMessage } from "@/lib/bdpm/messages";
import { memberShortName } from "@/lib/bdpm/people";
import { saveIdeaSafely } from "@/lib/bdpm/safe-save";
import { getBdpmApi } from "@/lib/bdpm/source";
import { formatTanggalId } from "@/lib/bdpm/tracker";
import { changeHold, newEntryId, normalizeWorkplan, pendingStop, relativeDays, todayWib } from "@/lib/bdpm/workplan";
import type { Actor, IdeaSummary } from "@/lib/bdpm/types";

type Answer = "stop" | "lanjut" | "hold";

const ANSWERS: { key: Answer; label: string; confirm: string }[] = [
  { key: "stop", label: "Setuju, hentikan", confirm: "Ya, hentikan proyek" },
  { key: "lanjut", label: "Tolak, lanjut saja", confirm: "Simpan: lanjut" },
  { key: "hold", label: "Hold dulu", confirm: "Simpan: hold" },
];

/** Usul stop yang belum diputuskan. Atasan menjawab langsung di sini; yang lain melihat statusnya. */
export function StopProposal({ idea, actor, onDone }: { idea: IdeaSummary; actor: Actor; onDone: () => void }) {
  const api = getBdpmApi();
  const today = todayWib();
  const stop = idea.status === "aktif" ? pendingStop(normalizeWorkplan(idea.workplan).decisions) : null;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!stop) return null;
  const inputId = `usul-stop-alasan-${idea.id}`;

  function choose(next: Answer) {
    setError(null);
    setAnswer(next);
    setReason(next === "stop" ? (stop?.note ?? "") : "");
  }

  async function submit() {
    if (!answer || !stop) return;
    if (answer !== "lanjut" && !reason.trim()) {
      setError("Tulis alasannya supaya keputusan sampai ke tim.");
      return;
    }
    setBusy(true);
    setError(null);
    const id = newEntryId("keputusan");
    try {
      const res: ApiResult<unknown> =
        answer === "stop"
          ? await api.stopIdea(idea.id, reason.trim())
          : await saveIdeaSafely(api, idea.id, (fresh) => {
              const wp = normalizeWorkplan(fresh.workplan);
              // Sudah dijawab atasan lain sejak halaman ini dibuka.
              if (pendingStop(wp.decisions)?.id !== stop.id) return null;
              const hold = answer === "hold";
              return {
                workplan: changeHold(wp, { hold, wasHold: fresh.onHold ?? false, reason: reason.trim(), by: memberShortName(actor), today, id, byAtasan: true }),
                onHold: hold,
              };
            });
      if (isOk(res)) {
        setAnswer(null);
        onDone();
      } else setError(`Belum tersimpan: ${errorMessage(res)}`);
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = ANSWERS.find((a) => a.key === answer);
  return (
    <div className="min-w-0 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm" role="group" aria-label={`Usul stop ${idea.title}`}>
      <p className="font-bold text-red-800">Usul stop, menunggu keputusan atasan</p>
      <p className="mt-0.5 break-words text-red-900">{stop.note || "Tanpa alasan tertulis."}</p>
      <p className="text-xs text-red-800">
        Diusulkan {stop.by || "-"}, {formatTanggalId(stop.on)} ({relativeDays(stop.on, today)})
      </p>
      {actor.roles.includes("atasan") ? (
        <div className="mt-2 flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {ANSWERS.map((a) => (
              <button key={a.key} type="button" className="chip min-h-[32px] text-xs" aria-pressed={answer === a.key} disabled={busy} onClick={() => choose(a.key)}>
                {a.label}
              </button>
            ))}
          </div>
          <FormError message={error} />
          {chosen ? (
            <>
              <label htmlFor={inputId} className="text-xs font-semibold text-slate-700">
                {chosen.key === "lanjut" ? "Catatan (opsional)" : "Alasan"}
              </label>
              <input id={inputId} className="field-input" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
              {chosen.key === "stop" ? <p className="text-xs text-red-800">Proyek pindah ke Tidak dilanjutkan dan tidak bisa diubah lagi.</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={chosen.key === "stop" ? "btn-danger is-solid" : "btn-yellow"} disabled={busy} onClick={() => void submit()}>
                  {busy ? "Menyimpan..." : chosen.confirm}
                </button>
                <button type="button" className="btn-line" disabled={busy} onClick={() => { setAnswer(null); setError(null); }}>Batal</button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
