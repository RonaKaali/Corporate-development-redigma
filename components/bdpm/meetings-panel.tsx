"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { MeetingRecorderBox, projectScope } from "@/components/bdpm/meeting-recorder";
import { Field, FormError } from "@/components/bdpm/common";
import { isOk } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { errorMessage } from "@/lib/bdpm/messages";
import { formatTanggalPanjang, meetingToMarkdown, notulenToWordHtml, parseTranscript } from "@/lib/bdpm/notulen";
import { splitPicNames } from "@/lib/bdpm/ops";
import { meetingsWith, saveIdeaSafely } from "@/lib/bdpm/safe-save";
import { newEntryId, normalizeWorkplan, sortedMeetings, todayWib } from "@/lib/bdpm/workplan";
import type { IdeaDetail, WorkplanMeeting } from "@/lib/bdpm/types";

/** Batas per notulensi supaya data proyek tetap ringan; transkrip mentah sebaiknya diringkas dulu. */
const MAX_NOTES = 20_000;

const blank = (): WorkplanMeeting => ({ id: "", on: todayWib(), title: "", participants: "", notes: "", followUp: "", nextOn: null, by: "" });

function downloadWord(projectTitle: string, m: WorkplanMeeting) {
  const name = `Notulensi ${projectTitle.replace(/[^\p{L}\p{N} _-]/gu, " ").replace(/\s+/g, " ").trim()} ${m.on}`;
  const url = URL.createObjectURL(new Blob([notulenToWordHtml(meetingToMarkdown(projectTitle, m), name)], { type: "application/msword" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Tab Notulensi: hasil setiap meeting proyek ini, tersimpan di database dan muncul di Kalender. */
export function MeetingsPanel({ idea, canEdit, onSaved }: { idea: IdeaDetail; canEdit: boolean; onSaved: () => void }) {
  const api = getBdpmApi();
  const wp = normalizeWorkplan(idea.workplan);
  const meetings = sortedMeetings(wp.meetings);
  const [form, setForm] = useState<WorkplanMeeting | null>(null);
  /** Notulensi yang sedang diubah, persis seperti saat dibuka. */
  const [opened, setOpened] = useState<WorkplanMeeting | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(change: (fresh: WorkplanMeeting[]) => WorkplanMeeting[] | null) {
    setBusy(true);
    setError(null);
    try {
      const res = await saveIdeaSafely(api, idea.id, (fresh) => {
        const now = normalizeWorkplan(fresh.workplan);
        const next = change(now.meetings);
        return next ? { workplan: { ...now, meetings: next } } : null;
      });
      if (isOk(res)) {
        setForm(null);
        setAsking(null);
        onSaved();
      } else setError(`Belum tersimpan: ${errorMessage(res)}`);
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.on) return setError("Tanggal meeting wajib diisi.");
    if (!form.notes.trim() && !form.followUp.trim()) return setError("Isi hasil meeting atau tindak lanjutnya dulu.");
    if (form.notes.length > MAX_NOTES) return setError(`Hasil meeting terlalu panjang (${form.notes.length.toLocaleString("id-ID")} dari maksimal ${MAX_NOTES.toLocaleString("id-ID")} huruf). Ringkas dulu.`);
    if (form.nextOn && form.nextOn <= form.on) return setError("Meeting berikutnya harus setelah tanggal meeting ini.");
    const added = { ...form, id: form.id || newEntryId("meeting") };
    void save((fresh) => (opened ? meetingsWith(fresh, opened, form) : [...fresh, added]));
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !form) return;
    if (!/\.(txt|srt|vtt|md)$/i.test(file.name) || file.size > 2_000_000) {
      setError("Yang bisa dimuat: file teks .txt, .srt, .vtt, atau .md, paling besar 2 MB.");
      return;
    }
    const raw = await file.text();
    const text = /\.(srt|vtt)$/i.test(file.name) ? parseTranscript(raw).map((l) => (l.time ? `[${l.time}] ${l.text}` : l.text)).join("\n") : raw.trim();
    setError(null);
    setForm((f) => (f ? { ...f, notes: f.notes.trim() ? `${f.notes.trim()}\n\n${text}` : text } : f));
  }

  /** Transkrip rekaman masuk ke Hasil meeting tanpa penanda waktu supaya muat dan enak dibaca. */
  function addTranscript(text: string) {
    const plain = parseTranscript(text).map((l) => l.text).join("\n");
    setForm((f) => (f && !f.notes.includes(plain) ? { ...f, notes: f.notes.trim() ? `${f.notes.trim()}\n\n${plain}` : plain } : f));
  }

  const set = (patch: Partial<WorkplanMeeting>) => setForm((f) => (f ? { ...f, ...patch } : f));

  return (
    <section className="ocard flex min-w-0 flex-col gap-3" aria-labelledby="notulensi-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="notulensi-heading" className="text-base font-bold">Notulensi meeting</h2>
          <p className="text-xs text-muted-foreground">Hasil setiap meeting proyek ini. Bisa dilihat semua tim, dan tanggalnya muncul di Kalender.</p>
        </div>
        {canEdit && !form ? (
          <button type="button" className="btn-yellow" onClick={() => { setError(null); setOpened(null); setForm(blank()); }}>+ Tambah notulensi</button>
        ) : null}
      </div>
      <FormError message={error} />

      {form ? (
        <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-slate-50 p-4" aria-label={form.id ? "Ubah notulensi" : "Tambah notulensi"}>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <Field label="Tanggal meeting" id="mt-on">
              <input id="mt-on" type="date" className="field-input" value={form.on} onChange={(e) => set({ on: e.target.value })} />
            </Field>
            <Field label="Topik" id="mt-title">
              <input id="mt-title" className="field-input" maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="cth. Review desain halaman utama" />
            </Field>
            <Field label="Peserta" id="mt-people">
              <input id="mt-people" className="field-input" maxLength={300} value={form.participants} onChange={(e) => set({ participants: e.target.value })} placeholder="cth. Mojo, Hilal, Riski" />
            </Field>
            <Field label="Notulis" id="mt-by">
              <input id="mt-by" className="field-input" maxLength={100} value={form.by} onChange={(e) => set({ by: e.target.value })} placeholder="Nama pencatat" />
            </Field>
          </div>
          {opened ? null : (
            <MeetingRecorderBox
              scope={projectScope(idea.id)}
              label={idea.title}
              names={[...form.participants.split(","), idea.title, ...splitPicNames(idea.picName)]}
              onTranscript={addTranscript}
            />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="mt-notes" className="field-label mb-0">Hasil meeting</label>
              <label className="chip cursor-pointer text-xs">
                Muat dari file teks
                <input type="file" accept=".txt,.srt,.vtt,.md,text/plain" className="sr-only" onChange={onFile} />
              </label>
            </div>
            <textarea id="mt-notes" className="field-input" rows={8} value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Apa saja yang dibahas dan disepakati" />
          </div>
          <Field label="Tindak lanjut" id="mt-follow">
            <textarea id="mt-follow" className="field-input" rows={3} maxLength={5000} value={form.followUp} onChange={(e) => set({ followUp: e.target.value })} placeholder="Catatan singkat. Tugas bernama dan bertenggat diisi di Tugas dari rapat, di atas." />
          </Field>
          <Field label="Meeting berikutnya (opsional)" id="mt-next">
            <input id="mt-next" type="date" className="field-input md:max-w-[220px]" value={form.nextOn ?? ""} onChange={(e) => set({ nextOn: e.target.value || null })} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-yellow" disabled={busy}>{busy ? "Menyimpan..." : "Simpan notulensi"}</button>
            <button type="button" className="btn-line" onClick={() => { setForm(null); setError(null); }} disabled={busy}>Batal</button>
          </div>
        </form>
      ) : null}

      {meetings.length === 0 && !form ? <p className="text-sm text-muted-foreground">Belum ada notulensi untuk proyek ini.</p> : null}
      {meetings.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {meetings.map((m, i) => (
            <li key={m.id} className="min-w-0 rounded-2xl border border-border">
              <details open={i === 0}>
                <summary className="cursor-pointer px-4 py-3 text-sm">
                  <span className="font-bold text-slate-900">{m.title || "Meeting proyek"}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{formatTanggalPanjang(m.on)}</span>
                </summary>
                <div className="flex min-w-0 flex-col gap-3 border-t border-border px-4 py-3 text-sm">
                  {m.participants || m.by ? (
                    <p className="text-xs text-muted-foreground">
                      {[m.participants ? `Peserta: ${m.participants}` : "", m.by ? `Notulis: ${m.by}` : ""].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                  {m.notes ? <p className="max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words">{m.notes}</p> : null}
                  {m.followUp ? (
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">Tindak lanjut</p>
                      <p className="whitespace-pre-wrap break-words">{m.followUp}</p>
                    </div>
                  ) : null}
                  {m.nextOn ? <p className="text-xs font-semibold text-[#07569D]">Meeting berikutnya: {formatTanggalPanjang(m.nextOn)}</p> : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="chip text-xs" onClick={() => downloadWord(idea.title, m)}>Unduh Word</button>
                    {canEdit && asking !== m.id ? (
                      <>
                        <button type="button" className="chip text-xs" disabled={busy} onClick={() => { setError(null); setOpened(m); setForm(m); }}>Ubah</button>
                        <button type="button" className="chip text-xs" disabled={busy} onClick={() => setAsking(m.id)}>Hapus</button>
                      </>
                    ) : null}
                    {canEdit && asking === m.id ? (
                      <span className="flex flex-wrap items-center gap-2 text-xs">
                        Hapus notulensi ini?
                        <button type="button" className="btn-danger is-solid" disabled={busy} onClick={() => void save((fresh) => fresh.filter((x) => x.id !== m.id))}>{busy ? "Menghapus..." : "Ya, hapus"}</button>
                        <button type="button" className="btn-line" disabled={busy} onClick={() => setAsking(null)}>Batal</button>
                      </span>
                    ) : null}
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
