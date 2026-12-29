"use client";

import { useEffect, useState, useSyncExternalStore, type ChangeEvent } from "react";
import Link from "next/link";
import { canCaptureOnline, type Source } from "@/lib/bdpm/transcribe/capture";
import { meetingRecorder as recorder } from "@/lib/bdpm/transcribe/recorder";
import { clock, namesPrompt } from "@/lib/bdpm/transcribe/text";

function useRecorder() {
  const state = useSyncExternalStore(recorder.subscribe, recorder.snapshot, recorder.serverSnapshot);
  useEffect(() => {
    void recorder.restore();
  }, []);
  return state;
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const fileName = (kind: string, ext: string) => {
  const wib = new Date(new Date(recorder.startedAt()).getTime() + 7 * 3_600_000).toISOString();
  return `${kind} meeting ${wib.slice(0, 10)} ${wib.slice(11, 16).replace(":", ".")}.${ext}`;
};

function MicIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function LevelMeter({ level }: { level: number }) {
  // Skala desibel supaya suara pelan tetap terlihat bergerak.
  const pct = Math.max(0, Math.min(100, ((20 * Math.log10(level + 1e-6) + 60) / 50) * 100));
  return (
    <span className="h-2 w-28 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
      <span className="block h-full rounded-full bg-[#07569D]" style={{ width: `${pct}%` }} />
    </span>
  );
}

const SOURCES: { key: Source; label: string }[] = [
  { key: "mic", label: "Meeting di ruangan" },
  { key: "online", label: "Meeting online (Zoom, Meet)" },
];

/**
 * Tombol rekam meeting + transkrip otomatis. Hasilnya diserahkan lewat `onTranscript`,
 * sekali saja per rekaman; sesudah itu bisa dimasukkan lagi dengan tombol.
 */
export function MeetingRecorderBox({ scope, label, names, onTranscript }: { scope: string; label: string; names: readonly string[]; onTranscript: (text: string, sourceName: string) => void }) {
  const s = useRecorder();
  const [source, setSource] = useState<Source>("mic");
  const [asking, setAsking] = useState(false);
  // Dibaca setelah tampil di browser, supaya tampilan server dan browser sama.
  const online = useSyncExternalStore(() => () => undefined, canCaptureOnline, () => false);
  const mine = s.scope === scope;

  const deliver = () => {
    const text = recorder.text();
    if (text) onTranscript(text, `rekaman ${clock(s.seconds)}`);
    recorder.markDelivered();
  };

  const ready = mine && s.phase === "done" && !s.delivered;
  useEffect(() => {
    if (ready) deliver();
    // Hanya saat transkrip baru selesai, bukan setiap kali tampilan berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void recorder.transcribeFile(file, scope, label, namesPrompt(names));
  }

  const box = "mt-2 flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-slate-50 p-3";

  if (s.phase === "elsewhere") {
    return (
      <div className={box}>
        <p className="text-sm text-slate-700">Perekam sedang dipakai di tab lain. Selesaikan atau hapus rekaman di tab itu, lalu muat ulang halaman ini.</p>
      </div>
    );
  }

  if (s.phase !== "idle" && !mine) {
    return (
      <div className={box}>
        <p className="text-sm text-slate-700">
          Masih ada rekaman di <Link href={scopeHref(s.scope)} className="link">{s.label}</Link>. Selesaikan atau hapus dulu sebelum merekam di sini.
        </p>
      </div>
    );
  }

  const discard = asking ? (
    <span className="flex flex-wrap items-center gap-2 text-xs">
      Rekaman dan transkripnya dihapus dari browser ini. Lanjut?
      <button type="button" className="btn-danger is-solid" onClick={() => { setAsking(false); void recorder.discard(); }}>Ya, hapus</button>
      <button type="button" className="btn-line" onClick={() => setAsking(false)}>Batal</button>
    </span>
  ) : (
    <button type="button" className="chip" onClick={() => setAsking(true)}>{s.phase === "done" ? "Hapus dan rekam baru" : "Hapus rekaman"}</button>
  );

  return (
    <div className={box} role="group" aria-label="Rekam meeting">
      {s.phase === "idle" || s.phase === "starting" ? (
        <>
          {online ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jenis meeting">
              {SOURCES.map((o) => (
                <button key={o.key} type="button" className="chip" aria-pressed={source === o.key} disabled={s.phase === "starting"} onClick={() => setSource(o.key)}>{o.label}</button>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-yellow" disabled={s.phase === "starting"} onClick={() => void recorder.start(source, scope, label, namesPrompt(names))}>
              <MicIcon className="h-4 w-4" /> {s.phase === "starting" ? "Menyiapkan..." : "Rekam meeting"}
            </button>
            {s.phase === "idle" ? (
              <label className="chip cursor-pointer">
                Unggah rekaman suara
                <input type="file" accept="audio/*,video/mp4,video/webm,.m4a,.mp3,.wav,.ogg,.opus" className="sr-only" onChange={onFile} />
              </label>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {source === "online"
              ? "Pilih tab atau layar meeting, lalu nyalakan pilihan bagikan audio. Suaramu ikut terekam lewat mikrofon."
              : "Taruh laptop atau HP di tengah meja. Makin dekat ke yang bicara, makin tepat hasilnya."}{" "}
            Beri tahu peserta kalau meeting direkam. Suara diproses di Cloudflare dan hanya tersimpan di browser ini.
          </p>
        </>
      ) : null}

      {s.phase === "recording" || s.phase === "paused" ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <span className={`h-2.5 w-2.5 rounded-full ${s.phase === "recording" ? "animate-pulse bg-red-600" : "bg-slate-400"}`} aria-hidden="true" />
              {s.phase === "recording" ? "Merekam" : "Dijeda"} <span className="tabular-nums">{clock(s.seconds)}</span>
            </span>
            <LevelMeter level={s.level} />
            <span className="flex flex-wrap gap-2">
              {s.phase === "recording" ? (
                <button type="button" className="btn-line" onClick={() => recorder.pause()}>Jeda</button>
              ) : (
                <button type="button" className="btn-line" onClick={() => recorder.resume()}>Lanjut merekam</button>
              )}
              <button type="button" className="btn-yellow" onClick={() => void recorder.stop()}>Selesai</button>
            </span>
          </div>
          {s.quiet ? <p className="text-xs font-semibold text-amber-700" role="alert">Belum ada suara yang masuk. Cek mikrofonnya.</p> : null}
          <p className="whitespace-pre-line text-xs text-slate-600">{s.preview || "Teks mulai muncul sekitar setengah menit setelah ada yang bicara."}</p>
        </>
      ) : null}

      {s.phase === "working" ? (
        <>
          <p className="text-sm font-semibold text-slate-900" role="status">
            {s.total ? `Membuat transkrip: ${s.finished} dari ${s.total} bagian selesai` : "Membuat transkrip..."}
          </p>
          <span className="pbar" role="progressbar" aria-label="Transkrip" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.total ? Math.round((s.finished / s.total) * 100) : 0}>
            <span style={{ width: `${s.total ? (s.finished / s.total) * 100 : 0}%` }} />
          </span>
          {s.failed ? (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn-yellow" onClick={() => recorder.retry()}>Coba lagi</button>
              {s.finished ? <button type="button" className="chip" onClick={deliver}>Pakai yang sudah ada</button> : null}
              <button type="button" className="chip" onClick={() => save(recorder.audio(), fileName("Rekaman", "wav"))}>Unduh rekaman</button>
              {discard}
            </div>
          ) : null}
        </>
      ) : null}

      {s.phase === "done" ? (
        <>
          <p className="text-sm text-slate-700" role="status">
            {s.preview
              ? <><span className="font-semibold text-slate-900">Transkrip {clock(s.seconds)} sudah masuk ke kotak di bawah.</span> Cek lagi nama orang, angka, dan istilah sebelum disimpan.</>
              : "Tidak ada ucapan yang terdengar di rekaman ini."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {s.preview ? (
              <>
                <button type="button" className="chip" onClick={() => save(new Blob([recorder.text()], { type: "text/plain;charset=utf-8" }), fileName("Transkrip", "txt"))}>Unduh transkrip</button>
                <button type="button" className="chip" onClick={deliver}>Masukkan lagi</button>
              </>
            ) : null}
            <button type="button" className="chip" onClick={() => save(recorder.audio(), fileName("Rekaman", "wav"))}>Unduh rekaman</button>
            {discard}
          </div>
        </>
      ) : null}

      {s.notice ? <p className="text-xs font-medium text-amber-700" role="status">{s.notice}</p> : null}
      {s.error ? <p className="text-xs font-medium text-danger" role="alert">{s.error}</p> : null}
    </div>
  );
}

const PROJECT = "proyek:";
export const projectScope = (id: string) => `${PROJECT}${id}`;
const scopeHref = (scope: string | null) => (scope?.startsWith(PROJECT) ? `/bdpm/proyek/${scope.slice(PROJECT.length)}` : "/bdpm/weekly");

/** Tanda kecil di semua halaman selama meeting direkam. */
export function RecordingPill() {
  const s = useRecorder();
  if (s.phase !== "recording" && s.phase !== "paused") return null;
  return (
    <div className="flex justify-center px-4 pt-3">
      <Link href={scopeHref(s.scope)} className="chip">
        <span className={`h-2 w-2 rounded-full ${s.phase === "recording" ? "bg-red-600" : "bg-slate-400"}`} aria-hidden="true" />
        {s.phase === "recording" ? "Merekam meeting" : "Rekaman dijeda"} <span className="tabular-nums">{clock(s.seconds)}</span> · {s.label}
      </Link>
    </div>
  );
}
