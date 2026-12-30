"use client";

import { useState, type ChangeEvent } from "react";
import { CopyIcon } from "@/components/bdpm/ui-bits";
import { MeetingRecorderBox } from "@/components/bdpm/meeting-recorder";
import { Field, useLoad } from "@/components/bdpm/common";
import { isOk } from "@/lib/bdpm/api";
import { errorMessage } from "@/lib/bdpm/messages";
import { getBdpmApi } from "@/lib/bdpm/source";
import { buildNotulen, formatTanggalPanjang, notulenFileName, notulenToWordHtml, parseTranscript } from "@/lib/bdpm/notulen";
import { openFollowUps, ownerName } from "@/lib/bdpm/my-work";
import { splitPicNames, weeklySummaryText } from "@/lib/bdpm/ops";
import { formatTanggalId } from "@/lib/bdpm/tracker";
import { lastMeetingOnOrBefore, newEntryId, todayWib } from "@/lib/bdpm/workplan";
import type { Actor, DashboardResponse, FollowUp, Member, NotulenFull } from "@/lib/bdpm/types";

/**
 * Notulen rapat weekly: rekam rapat di sini (atau tempel / unggah transkrip) →
 * notulen lengkap (tanggal, peserta, status, keputusan, pembahasan per proyek,
 * transkrip) siap diunduh sebagai Word. Arsip dibagi ke seluruh tim lewat database;
 * selama tabelnya belum ada, arsip disimpan di browser ini seperti sebelumnya.
 */

const ARCHIVE_KEY = "bdpm-notulen-v1";
const MAX_FILE_BYTES = 2_000_000;

interface SavedNotulen {
  id: string;
  date: string;
  savedAt: string;
  markdown: string;
}

function readArchive(): SavedNotulen[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(ARCHIVE_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedNotulen[]) : [];
    return Array.isArray(parsed) ? parsed.filter((n) => n && typeof n.markdown === "string") : [];
  } catch {
    return [];
  }
}

function writeArchive(list: SavedNotulen[]): boolean {
  try {
    window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function download(content: string, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const downloadWord = (markdown: string, date: string) =>
  download(notulenToWordHtml(markdown, notulenFileName(date)), `${notulenFileName(date)}.doc`, "application/msword");

export function NotulenCard({ data, actor, followUps, members }: { data: DashboardResponse; actor: Actor; followUps: readonly FollowUp[]; members: readonly Member[] }) {
  const api = getBdpmApi();
  const { state: team, reload: reloadTeam } = useLoad(() => api.listNotulen(), "notulen");
  const teamReady = team.kind === "ok" && team.data.ready;
  const shared = teamReady ? team.data.notulen : [];
  const canShare = teamReady && actor.roles.length > 0;
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const today = todayWib();
  const [date, setDate] = useState(() => lastMeetingOnOrBefore(today));
  const [participants, setParticipants] = useState("");
  const [notetaker, setNotetaker] = useState("");
  const [extraNotes, setExtraNotes] = useState("");
  const [transcript, setTranscript] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [resultDate, setResultDate] = useState(date);
  const [message, setMessage] = useState<string | null>(null);
  const [archive, setArchive] = useState<SavedNotulen[]>(readArchive);
  const lineCount = transcript.trim() ? parseTranscript(transcript).length : 0;

  /** Ejaan nama yang benar untuk transkrip: peserta, PIC, lalu judul proyek yang masih berjalan. */
  const running = data.ideas.filter((i) => i.status === "aktif");
  const names = [...participants.split(","), ...running.flatMap((i) => splitPicNames(i.picName)), ...running.map((i) => i.title)];

  /** Tugas yang dibuat di rapat tanggal ini, ditambah yang masih terbuka dari rapat sebelumnya. */
  const open = openFollowUps(followUps, data.ideas);
  const tasks = followUps
    .filter((f) => f.meetingOn === date || (f.meetingOn < date && open.includes(f)))
    .map((f) => ({ title: f.title, owner: ownerName(f.ownerId, members), dueOn: f.dueOn, project: data.ideas.find((i) => i.id === f.ideaId)?.title ?? null, done: f.status === "selesai" }));

  function addTranscript(text: string, source: string) {
    setTranscript((now) => (now.trim() && now.trim() !== text ? `${now.trim()}\n${text}` : text));
    setSourceName(source);
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setMessage("File terlalu besar (maks 2 MB teks). Pecah transkripnya atau tempel manual.");
      return;
    }
    if (!/\.(txt|srt|vtt|md)$/i.test(file.name)) {
      setMessage("Format yang didukung: .txt, .srt, .vtt, .md (hasil transkrip Whisper dsb).");
      return;
    }
    setTranscript(await file.text());
    setSourceName(file.name);
    setMessage(`Transkrip "${file.name}" dimuat.`);
  }

  function generate() {
    if (!transcript.trim()) {
      setMessage("Tempel atau unggah transkrip rapat dulu.");
      return;
    }
    setResultDate(date);
    setResult(
      buildNotulen({ date, participants, notetaker, extraNotes, sourceName, transcript, ideas: data.ideas, today, tasks }),
    );
    setMessage(null);
  }

  /** Tanggal ikut disimpan saat notulen dibuat, supaya arsip tidak salah tanggal bila isian diubah. */
  function saveLocal(markdown: string, on: string) {
    const next = [{ id: newEntryId("notulen"), date: on, savedAt: new Date().toISOString(), markdown }, ...archive].slice(0, 30);
    if (writeArchive(next)) {
      setArchive(next);
      setMessage("Notulen disimpan di browser ini saja. Arsip tim belum aktif.");
    } else {
      setMessage("Gagal menyimpan: penyimpanan browser penuh/ditolak. Unduh file Word-nya saja.");
    }
  }

  async function task(run: () => Promise<string>) {
    setBusy(true);
    try {
      setMessage(await run());
    } catch {
      setMessage("Terjadi kesalahan tak terduga. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function share(markdown: string, on: string, localId?: string): Promise<string> {
    const res = await api.addNotulen({ meetingOn: on, markdown });
    if (!isOk(res)) return `Belum tersimpan ke arsip tim: ${errorMessage(res)}`;
    if (localId) remove(localId);
    reloadTeam();
    return "Notulen tersimpan di arsip tim. Semua anggota bisa membukanya.";
  }

  const save = () => {
    if (!result) return;
    if (canShare) void task(() => share(result, resultDate));
    else saveLocal(result, resultDate);
  };

  const openShared = (id: string, use: (n: NotulenFull) => void) =>
    void task(async () => {
      const res = await api.getNotulen(id);
      if (!isOk(res)) return `Notulen belum bisa dibuka: ${errorMessage(res)}`;
      use(res.notulen);
      return "Notulen dibuka dari arsip tim.";
    });

  const removeShared = (id: string) =>
    void task(async () => {
      const res = await api.deleteNotulen(id);
      setAsking(null);
      reloadTeam();
      return isOk(res) ? "Notulen dihapus dari arsip tim." : `Belum terhapus: ${errorMessage(res)}`;
    });

  function show(markdown: string, on: string) {
    setResult(markdown);
    setResultDate(on);
    setDate(on);
  }

  function remove(id: string) {
    const next = archive.filter((n) => n.id !== id);
    if (writeArchive(next)) setArchive(next);
  }

  async function copy(text: string, okMsg: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(okMsg);
    } catch {
      setMessage("Browser menolak menyalin otomatis. Unduh filenya saja.");
    }
  }

  return (
    <section className="ocard min-w-0" aria-labelledby="notulen-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="notulen-heading" className="text-base font-bold">Notulen rapat</h2>
          <p className="text-xs text-muted-foreground">
            Rekam meeting, transkripnya dibuat otomatis, lalu tekan Buat notulen. Hasilnya lengkap (tanggal, peserta, keputusan,
            pembahasan per proyek, transkrip) dan siap diunduh sebagai Word.
          </p>
        </div>
        <button
          type="button"
          className="chip text-xs"
          onClick={() => copy(weeklySummaryText(data.ideas, date, today, tasks.filter((t) => !t.done).map((t) => `${t.owner}: ${t.title}${t.project ? ` (${t.project})` : ""}, tenggat ${formatTanggalId(t.dueOn)}`)), "Ringkasan singkat untuk grup WA tersalin.")}
        >
          <CopyIcon className="h-3.5 w-3.5" /> Salin ringkasan singkat (WA)
        </button>
      </div>

      <MeetingRecorderBox scope="weekly" label="Weekly" names={names} onTranscript={addTranscript} />

      <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-3">
        <Field label="Tanggal rapat" id="nt-date" hint={formatTanggalPanjang(date)}>
          <input id="nt-date" type="date" className="field-input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
        <Field label="Peserta" id="nt-peserta">
          <input id="nt-peserta" className="field-input" value={participants} onChange={(e) => setParticipants(e.target.value)} placeholder="cth. Mojo, Hilal, Riski, Rifqi" />
        </Field>
        <Field label="Notulis" id="nt-notulis">
          <input id="nt-notulis" className="field-input" value={notetaker} onChange={(e) => setNotetaker(e.target.value)} placeholder="Nama pencatat" />
        </Field>
      </div>

      <div className="mt-1 flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="nt-transkrip" className="field-label mb-0">Transkrip rapat</label>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            {lineCount ? `${lineCount} baris terbaca` : null}
            <label className="chip cursor-pointer text-xs">
              Unggah file transkrip
              <input type="file" accept=".txt,.srt,.vtt,.md,text/plain" className="sr-only" onChange={onFile} />
            </label>
          </span>
        </div>
        <textarea
          id="nt-transkrip"
          className="field-input font-mono text-xs"
          rows={8}
          value={transcript}
          onChange={(e) => {
            setTranscript(e.target.value);
            if (!sourceName) setSourceName("ditempel manual");
          }}
          placeholder={"Tempel transkrip di sini, cth.\n[00:01 - 00:13] Selamat siang teman-teman...\n[10:25 - 10:31] Mas Mojo, Motion Craft sampai mana?"}
        />
      </div>

      <Field label="Catatan lain (opsional)" id="nt-catatan">
        <textarea id="nt-catatan" className="field-input" rows={2} value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} placeholder="Hal di luar proyek, pengumuman, dsb." />
      </Field>

      <div className="mt-1 flex flex-wrap gap-2">
        <button type="button" className="btn-yellow" onClick={generate}>Buat notulen</button>
        {result ? (
          <>
            <button type="button" className="btn-accent" onClick={() => downloadWord(result, resultDate)}>Unduh Word (.doc)</button>
            <button type="button" className="chip" onClick={() => download(result, `${notulenFileName(resultDate)}.md`, "text/markdown;charset=utf-8")}>Unduh .md</button>
            <button type="button" className="chip" onClick={() => copy(result, "Notulen lengkap tersalin.")}>Salin teks</button>
            {canShare || team.kind !== "loading" ? <button type="button" className="chip" disabled={busy} onClick={save}>{canShare ? "Simpan ke arsip tim" : "Simpan di browser ini"}</button> : null}
          </>
        ) : null}
      </div>
      {message ? <p className="text-xs font-medium text-[#07569D]" role="status">{message}</p> : null}

      {result ? (
        <div className="mt-2 overflow-hidden rounded-2xl border border-border">
          <div className="border-b border-border bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">Pratinjau notulen</div>
          <iframe
            title="Pratinjau notulen"
            sandbox=""
            className="h-[480px] w-full bg-white"
            srcDoc={notulenToWordHtml(result, notulenFileName(resultDate))}
          />
        </div>
      ) : null}

      {team.kind === "error" ? (
        <p className="mt-3 text-xs text-danger" role="alert">
          Arsip tim gagal dimuat: {errorMessage(team.error)}{" "}
          <button type="button" className="link" onClick={reloadTeam}>Coba lagi</button>
        </p>
      ) : null}
      {teamReady ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs font-semibold text-muted-foreground">Arsip notulen tim (bisa dibuka semua anggota)</p>
          {shared.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Belum ada notulen di arsip tim.</p> : null}
          <ul className="mt-1 flex flex-col divide-y divide-slate-100">
            {shared.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-semibold">{formatTanggalPanjang(n.meetingOn)}</span>
                  <span className="ml-2 text-xs text-muted-foreground">disimpan {formatTanggalPanjang(todayWib(new Date(n.createdAt)))}</span>
                </span>
                {asking === n.id ? (
                  <span className="flex flex-wrap items-center gap-2 text-xs">
                    Hapus untuk semua anggota?
                    <button type="button" className="btn-danger is-solid" disabled={busy} onClick={() => removeShared(n.id)}>Ya, hapus</button>
                    <button type="button" className="btn-line" disabled={busy} onClick={() => setAsking(null)}>Batal</button>
                  </span>
                ) : (
                  <span className="flex gap-1.5">
                    <button type="button" className="chip text-xs" disabled={busy} onClick={() => openShared(n.id, (full) => downloadWord(full.markdown, full.meetingOn))}>Unduh Word</button>
                    <button type="button" className="chip text-xs" disabled={busy} onClick={() => openShared(n.id, (full) => show(full.markdown, full.meetingOn))}>Lihat</button>
                    {actor.roles.length > 0 && (n.createdBy === actor.userId || actor.roles.includes("atasan")) ? (
                      <button type="button" className="chip text-xs" disabled={busy} onClick={() => setAsking(n.id)} aria-label={`Hapus notulen tim ${n.meetingOn}`}>Hapus</button>
                    ) : null}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {archive.length > 0 ? (
        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs font-semibold text-muted-foreground">{canShare ? "Masih di browser ini, belum dilihat tim" : "Arsip notulen (tersimpan di browser ini)"}</p>
          <ul className="mt-1 flex flex-col divide-y divide-slate-100">
            {archive.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-semibold">{formatTanggalPanjang(n.date)}</span>
                  <span className="ml-2 text-xs text-muted-foreground">disimpan {formatTanggalPanjang(n.savedAt.slice(0, 10))}</span>
                </span>
                <span className="flex gap-1.5">
                  <button type="button" className="chip text-xs" onClick={() => downloadWord(n.markdown, n.date)}>Unduh Word</button>
                  <button type="button" className="chip text-xs" onClick={() => show(n.markdown, n.date)}>Lihat</button>
                  {canShare ? <button type="button" className="chip text-xs" disabled={busy} onClick={() => void task(() => share(n.markdown, n.date, n.id))}>Kirim ke arsip tim</button> : null}
                  <button type="button" className="chip text-xs" onClick={() => remove(n.id)} aria-label={`Hapus notulen ${n.date}`}>Hapus</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
