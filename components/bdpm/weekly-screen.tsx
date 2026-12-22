"use client";

import { useState } from "react";
import Link from "next/link";
import { BdpmPage, LoadView, useLoad } from "@/components/bdpm/common";
import { CalendarIcon, CopyIcon, DueChip, PicChips, ProgressBar } from "@/components/bdpm/ui-bits";
import { getBdpmApi } from "@/lib/bdpm/source";
import { isOk } from "@/lib/bdpm/api";
import { errorMessage } from "@/lib/bdpm/messages";
import { PROJECT_STEPS, formatTanggalId, progressValue } from "@/lib/bdpm/tracker";
import { DECISION_KIND_LABELS, isStale, stepIndexOf, weeklySummaryText } from "@/lib/bdpm/ops";
import {
  HANDOVER_LABELS,
  clarityMissing,
  currentStepIndex,
  handoverStatus,
  nextWeeklyMeeting,
  normalizeWorkplan,
  sortedUpdates,
  todayWib,
  newEntryId,
} from "@/lib/bdpm/workplan";
import type { DashboardResponse, IdeaSummary, WeeklyDecisionKind } from "@/lib/bdpm/types";

const DECISION_STYLE: Record<WeeklyDecisionKind, string> = {
  lanjut: "badge-selesai",
  hold: "badge-masalah",
  stop: "badge-kirim",
};

/** Catat keputusan rapat untuk satu proyek: lanjut / hold / usul stop + catatan. */
function DecisionBox({ idea, meeting, onSaved }: { idea: IdeaSummary; meeting: string; onSaved: () => void }) {
  const api = getBdpmApi();
  const wp = normalizeWorkplan(idea.workplan);
  const latest = [...wp.decisions].sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id))[0];
  const [kind, setKind] = useState<WeeklyDecisionKind | null>(null);
  const [note, setNote] = useState("");
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!kind) return;
    if (kind !== "lanjut" && !note.trim()) {
      setError("Tulis alasannya supaya keputusan sampai ke tim.");
      return;
    }
    setBusy(true);
    setError(null);
    const entry = { id: newEntryId("keputusan"), on: meeting, decision: kind, note: note.trim(), by: by.trim() || "Rapat weekly" };
    const next = {
      ...wp,
      decisions: [...wp.decisions, entry],
      ...(kind === "hold"
        ? { holdReason: note.trim(), holdDecidedBy: entry.by, holdSince: idea.onHold && wp.holdSince ? wp.holdSince : todayWib() }
        : kind === "lanjut"
          ? { holdReason: "", holdDecidedBy: "", holdSince: null }
          : {}),
    };
    try {
      const res = await api.updateIdea(idea.id, {
        workplan: next,
        ...(kind === "hold" ? { onHold: true } : kind === "lanjut" ? { onHold: false } : {}),
      });
      if (isOk(res)) {
        setKind(null);
        setNote("");
        onSaved();
      } else {
        setError(`Belum tersimpan: ${errorMessage(res)}`);
      }
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 rounded-2xl bg-slate-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600">Keputusan rapat:</span>
        {(Object.keys(DECISION_KIND_LABELS) as WeeklyDecisionKind[]).map((k) => (
          <button key={k} type="button" className="chip min-h-[30px] text-xs" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>
            {DECISION_KIND_LABELS[k]}
          </button>
        ))}
        {latest ? (
          <span className="ml-auto text-[11px] text-muted-foreground">
            Terakhir: <span className={`badge ${DECISION_STYLE[latest.decision]}`}>{DECISION_KIND_LABELS[latest.decision]}</span>{" "}
            {formatTanggalId(latest.on)}
          </span>
        ) : null}
      </div>
      {kind ? (
        <div className="mt-2 grid min-w-0 gap-2 md:grid-cols-[1fr_160px_auto]">
          <input
            aria-label="Catatan keputusan"
            className="field-input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={kind === "lanjut" ? "Catatan (opsional), cth. kejar demo minggu depan" : "Alasan (wajib)"}
          />
          <input aria-label="Diputuskan oleh" className="field-input" value={by} onChange={(e) => setBy(e.target.value)} placeholder="Oleh, cth. Atasan" />
          <button type="button" className="btn-yellow" disabled={busy} onClick={save}>{busy ? "Menyimpan..." : "Simpan"}</button>
          {kind === "stop" ? (
            <p className="text-[11px] text-muted-foreground md:col-span-3">
              Usul stop hanya dicatat. Menghentikan proyek tetap lewat aksi tahap &quot;Tolak&quot; oleh atasan di halaman detail.
            </p>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="mt-2 text-xs text-red-600" role="alert">{error}</p> : null}
    </div>
  );
}

function WeeklyProjectCard({ idea, data, meeting, onSaved }: { idea: IdeaSummary; data: DashboardResponse; meeting: string; onSaved: () => void }) {
  const weekly = data.weekly?.find((w) => w.ideaId === idea.id)?.report;
  const progress = progressValue(idea);
  const wp = normalizeWorkplan(idea.workplan);
  const today = todayWib();
  const stepIdx = currentStepIndex(wp.steps);
  const lastUpdate = sortedUpdates(wp.updates)[0];
  const stale = isStale(idea, today);
  const inMonitoring = idea.currentStage === "pemantauan" || idea.currentStage === "penutupan";
  const bigStep = PROJECT_STEPS[stepIndexOf(idea.currentStage)]?.label;
  const isIdea = stepIndexOf(idea.currentStage) < 2;
  const clarityLeft = clarityMissing(wp.clarity).length;

  return (
    <article className="ocard min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/bdpm/ide/${idea.id}`} className="link text-base font-bold break-words">{idea.title}</Link>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {bigStep ? <span className="badge badge-baru">{bigStep}</span> : null}
            {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
            {stale ? <span className="badge badge-proses">Perlu update</span> : null}
            {inMonitoring ? <span className="badge badge-netral">{HANDOVER_LABELS[handoverStatus(wp.handover, today)]}</span> : null}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <PicChips value={idea.picName} />
          <DueChip targetOn={idea.targetOn} today={today} active={!idea.onHold} />
        </div>
      </div>

      {isIdea ? null : <div className="mt-2 max-w-md"><ProgressBar value={progress} /></div>}

      <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm md:grid-cols-2">
        {wp.objectiveStatement ? (
          <div className="md:col-span-2"><dt className="inline font-semibold">Objektif: </dt><dd className="inline">{wp.objectiveStatement}</dd></div>
        ) : null}
        {idea.onHold ? (
          <div className="md:col-span-2 rounded-xl bg-red-50 px-3 py-2 text-red-800">
            <dt className="inline font-semibold">Alasan hold: </dt>
            <dd className="inline">
              {wp.holdReason || "belum dicatat"}
              {wp.holdDecidedBy ? ` · diputuskan ${wp.holdDecidedBy}` : ""}
              {wp.holdSince ? ` · sejak ${formatTanggalId(wp.holdSince)}` : ""}
            </dd>
          </div>
        ) : null}
        {wp.steps.length > 0 ? (
          <div>
            <dt className="inline font-semibold">Langkah sekarang: </dt>
            <dd className="inline">{stepIdx === -1 ? "semua selesai" : `${stepIdx + 1}/${wp.steps.length} — ${wp.steps[stepIdx].title}`}</dd>
          </div>
        ) : null}
        {isIdea ? (
          <div>
            <dt className="inline font-semibold">Kejelasan ide: </dt>
            <dd className="inline">{clarityLeft === 0 ? "lengkap (4/4)" : `${4 - clarityLeft}/4 pertanyaan terjawab`}</dd>
          </div>
        ) : null}
        {wp.ideaSource ? (
          <div><dt className="inline font-semibold">Sumber ide: </dt><dd className="inline">{wp.ideaSource}</dd></div>
        ) : null}
        <div className={isIdea && !lastUpdate ? "hidden" : ""}>
          <dt className="inline font-semibold">Update terakhir: </dt>
          <dd className="inline">{lastUpdate ? `${formatTanggalId(lastUpdate.on)} (${lastUpdate.by}) — ${lastUpdate.note}` : "belum ada"}</dd>
        </div>
        {weekly ? (
          <>
            <div><dt className="inline font-semibold">Selesai minggu ini: </dt><dd className="inline">{weekly.done || "—"}</dd></div>
            <div><dt className="inline font-semibold">Berikutnya: </dt><dd className="inline">{weekly.next || "—"}</dd></div>
            <div className="md:col-span-2"><dt className="inline font-semibold">Blocker: </dt><dd className="inline">{weekly.blockers || "Tidak ada"}</dd></div>
          </>
        ) : null}
      </dl>

      <DecisionBox idea={idea} meeting={meeting} onSaved={onSaved} />
    </article>
  );
}

function CopySummary({ data, meeting }: { data: DashboardResponse; meeting: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const [show, setShow] = useState(false);
  const text = weeklySummaryText(data.ideas, meeting, todayWib());

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
    } catch {
      setState("fail");
      setShow(true);
    }
    setTimeout(() => setState("idle"), 2500);
  }

  return (
    <section className="ocard min-w-0" aria-labelledby="ringkasan-wa">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="ringkasan-wa" className="text-base font-bold">Ringkasan untuk grup</h2>
          <p className="text-xs text-muted-foreground">Salin hasil weekly lalu tempel ke grup WhatsApp tim, supaya keputusan sampai ke semua orang.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="chip" onClick={() => setShow(!show)}>{show ? "Tutup" : "Lihat teks"}</button>
          <button type="button" className="btn-yellow" onClick={copy}>
            <CopyIcon className="h-4 w-4" /> {state === "ok" ? "Tersalin ✓" : "Salin ringkasan"}
          </button>
        </div>
      </div>
      {state === "fail" ? <p className="text-xs text-red-600">Browser menolak menyalin otomatis — salin manual dari kotak di bawah.</p> : null}
      {show ? <textarea readOnly className="field-input mt-2 font-mono text-xs" rows={12} value={text} aria-label="Teks ringkasan weekly" /> : null}
    </section>
  );
}

/** Agenda weekly follow-up Corporate Development: Kamis 12.00–13.00 WIB. */
export function WeeklyScreen() {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.dashboard(), "weekly");
  const meeting = nextWeeklyMeeting();

  return (
    <BdpmPage title="Weekly follow-up" subtitle="Rapat mingguan tiap Kamis 12.00–13.00 WIB: progress, blocker, lalu keputusan lanjut / hold / stop.">
      <LoadView state={state} reload={reload}>
        {(data: DashboardResponse) => {
          const running = data.ideas.filter((i) => i.status === "aktif" && !i.onHold);
          const active = running.filter((i) => stepIndexOf(i.currentStage) >= 2)
            .sort((a, b) => stepIndexOf(b.currentStage) - stepIndexOf(a.currentStage));
          const incoming = running.filter((i) => stepIndexOf(i.currentStage) < 2);
          const held = data.ideas.filter((i) => i.status === "aktif" && i.onHold);
          const openEscalations = data.openEscalations ?? [];
          const titleOf = (id: string) => data.ideas.find((i) => i.id === id)?.title ?? id;
          const today = todayWib();
          const stale = active.filter((i) => isStale(i, today));
          const decidedToday = data.ideas.filter((i) => normalizeWorkplan(i.workplan).decisions.some((d) => d.on === meeting)).length;
          const refresh = reload;

          return (
            <div className="flex min-w-0 flex-col gap-5">
              <section className="hero">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15"><CalendarIcon className="h-6 w-6 text-[#FEC701]" /></span>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">Rapat berikutnya</p>
                    <h2 className="text-2xl font-extrabold">Kamis, {formatTanggalId(meeting)} · 12.00–13.00 WIB</h2>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">
                  {[
                    ["Proyek dibahas", active.length + incoming.length],
                    ["Hold", held.length],
                    ["Perlu update dulu", stale.length],
                    ["Sudah diputuskan", `${decidedToday}/${running.length + held.length}`],
                  ].map(([label, value]) => (
                    <div key={label} className="stat">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-white/70">{label}</span>
                      <span className="text-2xl font-extrabold">{value}</span>
                    </div>
                  ))}
                </div>
              </section>

              {stale.length > 0 ? (
                <section className="rounded-3xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <span className="font-semibold">Minta update sebelum rapat:</span>{" "}
                  {stale.map((i, n) => (
                    <span key={i.id}>
                      {n > 0 ? ", " : ""}
                      <Link href={`/bdpm/ide/${i.id}`} className="link">{i.title}</Link>
                    </span>
                  ))}
                </section>
              ) : null}

              <CopySummary data={data} meeting={meeting} />

              <section className="flex min-w-0 flex-col gap-3" aria-labelledby="weekly-aktif">
                <h2 id="weekly-aktif" className="text-lg font-bold">Proyek berjalan</h2>
                {active.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada proyek berjalan.</p>
                ) : (
                  active.map((idea) => <WeeklyProjectCard key={`${idea.id}-${idea.updatedAt}`} idea={idea} data={data} meeting={meeting} onSaved={refresh} />)
                )}
              </section>

              <section className="flex min-w-0 flex-col gap-3" aria-labelledby="weekly-ide">
                <div>
                  <h2 id="weekly-ide" className="text-lg font-bold">Ide masuk &amp; inisiasi</h2>
                  <p className="text-xs text-muted-foreground">Putuskan: lanjut ke perencanaan, hold (dibukukan dulu), atau usul tidak dilanjutkan.</p>
                </div>
                {incoming.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada ide yang menunggu.</p>
                ) : (
                  incoming.map((idea) => <WeeklyProjectCard key={`${idea.id}-${idea.updatedAt}`} idea={idea} data={data} meeting={meeting} onSaved={refresh} />)
                )}
              </section>

              <section className="flex min-w-0 flex-col gap-3" aria-labelledby="weekly-hold">
                <h2 id="weekly-hold" className="text-lg font-bold">Hold / dibukukan</h2>
                {held.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada proyek yang sedang hold.</p>
                ) : (
                  held.map((idea) => <WeeklyProjectCard key={`${idea.id}-${idea.updatedAt}`} idea={idea} data={data} meeting={meeting} onSaved={refresh} />)
                )}
              </section>

              <section className="ocard min-w-0" aria-labelledby="weekly-keputusan">
                <h2 id="weekly-keputusan" className="text-base font-bold">Eskalasi menunggu atasan</h2>
                {openEscalations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada eskalasi terbuka.</p>
                ) : (
                  <ul className="mt-1 flex flex-col divide-y divide-slate-100">
                    {openEscalations.map((esc) => (
                      <li key={esc.id} className="py-2 text-sm">
                        <Link href={`/bdpm/ide/${esc.ideaId}`} className="link">{titleOf(esc.ideaId)}</Link>
                        <p className="break-words text-slate-700">{esc.question}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
