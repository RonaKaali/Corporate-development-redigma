"use client";

import { useState } from "react";
import Link from "next/link";
import { BdpmPage, LoadView, dashboardWithActor, useLoad, type DashboardWithActor } from "@/components/bdpm/common";
import { canEditProject } from "@/lib/bdpm/project-access";
import { saveIdeaSafely } from "@/lib/bdpm/safe-save";
import { CalendarIcon, DueChip, PicChips, ProgressBar } from "@/components/bdpm/ui-bits";
import { getBdpmApi } from "@/lib/bdpm/source";
import { isOk, type ApiResult, type BdpmApi } from "@/lib/bdpm/api";
import { errorMessage } from "@/lib/bdpm/messages";
import { PROJECT_STEPS, formatTanggalId, progressValue } from "@/lib/bdpm/tracker";
import { DECISION_KIND_LABELS, isStale, stepIndexOf } from "@/lib/bdpm/ops";
import { FollowUpCard, FollowUpForm } from "@/components/bdpm/follow-ups";
import { NotulenCard } from "@/components/bdpm/notulen-card";
import { ReminderCard } from "@/components/bdpm/reminder-card";
import { StopProposal } from "@/components/bdpm/stop-proposal";
import {
  HANDOVER_LABELS,
  agendaMeeting,
  clarityMissing,
  daysBetween,
  weeklyProgress,
  currentStepIndex,
  handoverStatus,
  lastMeetingOnOrBefore,
  changeHold,
  decisionsForMeeting,
  nextWeeklyMeeting,
  normalizeWorkplan,
  sortedUpdates,
  todayWib,
  newEntryId,
} from "@/lib/bdpm/workplan";
import type { Actor, FollowUp, IdeaSummary, Member, WeeklyDecisionKind } from "@/lib/bdpm/types";

const DECISION_STYLE: Record<WeeklyDecisionKind, string> = {
  lanjut: "badge-selesai",
  hold: "badge-masalah",
  stop: "badge-kirim",
};

/** Catat keputusan rapat untuk satu proyek: lanjut / hold / usul stop + catatan. */
function DecisionBox({ idea, actor, onSaved }: { idea: IdeaSummary; actor: Actor; onSaved: () => void }) {
  const api = getBdpmApi();
  const wp = normalizeWorkplan(idea.workplan);
  const latest = [...wp.decisions].sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id))[0];
  const [kind, setKind] = useState<WeeklyDecisionKind | null>(null);
  const [note, setNote] = useState("");
  const [by, setBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isAtasan = actor.roles.includes("atasan");

  async function save() {
    if (!kind) return;
    if (kind !== "lanjut" && !note.trim()) {
      setError("Tulis alasannya supaya keputusan sampai ke tim.");
      return;
    }
    setBusy(true);
    setError(null);
    const id = newEntryId("keputusan");
    const decidedBy = by.trim() || "Rapat weekly";
    try {
      const res = await saveIdeaSafely(api, idea.id, (fresh) => {
        const now = normalizeWorkplan(fresh.workplan);
        if (kind === "stop") {
          return { workplan: { ...now, decisions: [...now.decisions, { id, on: todayWib(), decision: kind, note: note.trim(), by: decidedBy }] } };
        }
        const hold = kind === "hold";
        return {
          workplan: changeHold(now, { hold, wasHold: fresh.onHold ?? false, reason: note.trim(), by: decidedBy, today: todayWib(), id, byAtasan: isAtasan }),
          onHold: hold,
        };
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
              Usul stop masuk ke Tugasku atasan dan ditagih terus sampai atasan memutuskan.
            </p>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="mt-2 text-xs text-red-600" role="alert">{error}</p> : null}
    </div>
  );
}

function WeeklyProjectCard({ idea, data, onSaved }: { idea: IdeaSummary; data: WeeklyData; onSaved: () => void }) {
  const { actor } = data;
  const canEdit = canEditProject(idea, actor);
  const [adding, setAdding] = useState(false);
  const progress = progressValue(idea);
  const wp = normalizeWorkplan(idea.workplan);
  const today = todayWib();
  const stepIdx = currentStepIndex(wp.steps);
  const lastUpdate = sortedUpdates(wp.updates)[0];
  const meeting = agendaMeeting(today);
  const week = weeklyProgress(wp, meeting);
  // Laporan mingguan lama hanya dipakai selama belum ada update progres minggu itu.
  const report = data.weekly?.find((w) => w.ideaId === idea.id)?.report;
  const legacy = week.done.length === 0 && report && daysBetween(report.weekStart, meeting) <= 10 ? report : null;
  const nextText = legacy?.next || week.next;
  const blocker = legacy?.blockers || week.blocker;
  const tasks = data.followUps.filter((f) => f.ideaId === idea.id && f.status === "terbuka").length;
  const stale = isStale(idea, today);
  const inMonitoring = idea.currentStage === "pemantauan" || idea.currentStage === "penutupan";
  const bigStep = PROJECT_STEPS[stepIndexOf(idea.currentStage)]?.label;
  const isIdea = stepIndexOf(idea.currentStage) < 2;
  const clarityLeft = clarityMissing(wp.clarity).length;

  return (
    <article className="ocard min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/bdpm/proyek/${idea.id}`} className="link text-base font-bold break-words">{idea.title}</Link>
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
        {isIdea && !lastUpdate ? null : (
          <>
            <div className="md:col-span-2">
              <dt className="font-semibold">Update minggu ini:</dt>
              <dd>
                {week.done.length ? (
                  <ul className="list-disc pl-5">
                    {week.done.map((u) => <li key={u.id} className="break-words">{u.note} <span className="text-xs text-muted-foreground">({formatTanggalId(u.on)}, {u.by})</span></li>)}
                  </ul>
                ) : legacy ? legacy.done : (
                  <span className="text-muted-foreground">Belum ada{lastUpdate ? `. Terakhir ${formatTanggalId(lastUpdate.on)}: ${lastUpdate.note}` : ""}</span>
                )}
              </dd>
            </div>
            <div><dt className="inline font-semibold">Berikutnya: </dt><dd className="inline break-words">{nextText || "belum diisi"}</dd></div>
            <div><dt className="inline font-semibold">Kendala: </dt><dd className={`inline break-words ${blocker ? "font-semibold text-red-700" : ""}`}>{blocker || "tidak ada"}</dd></div>
          </>
        )}
      </dl>

      <div className="mt-2 empty:hidden"><StopProposal idea={idea} actor={actor} onDone={onSaved} /></div>
      {canEdit ? <DecisionBox idea={idea} actor={actor} onSaved={onSaved} /> : null}
      {adding ? (
        <div className="mt-2">
          <FollowUpForm members={data.members} ideaId={idea.id} meetingOn={lastMeetingOnOrBefore(today)} onCancel={() => setAdding(false)} onDone={() => { setAdding(false); onSaved(); }} />
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {data.ready && actor.roles.length > 0 ? <button type="button" className="chip text-xs" onClick={() => setAdding(true)}>+ Tugas dari rapat</button> : null}
          {tasks ? <a href="#tugas-rapat" className="link text-xs">{tasks} tugas masih terbuka</a> : null}
        </div>
      )}
    </article>
  );
}

type WeeklyData = DashboardWithActor & { members: Member[]; ready: boolean; followUps: FollowUp[] };

async function loadWeekly(api: BdpmApi): Promise<ApiResult<WeeklyData>> {
  const [data, members, followUps] = await Promise.all([dashboardWithActor(api), api.members(), api.listFollowUps()]);
  if (!isOk(data)) return data;
  if (!isOk(members)) return members;
  if (!isOk(followUps)) return followUps;
  return { ...data, members: members.members, ready: followUps.ready, followUps: followUps.followUps };
}

/** Agenda weekly follow-up Corporate Development: Kamis 12.00–13.00 WIB. */
export function WeeklyScreen() {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => loadWeekly(api), "weekly");
  const meeting = nextWeeklyMeeting();
  /** Rapat yang keputusannya sedang dicatat: Kamis hari ini atau Kamis terakhir. */
  const lastMeeting = lastMeetingOnOrBefore(todayWib());

  return (
    <BdpmPage title="Weekly follow-up" subtitle="Rapat mingguan tiap Kamis 12.00–13.00 WIB: progress, blocker, lalu keputusan lanjut / hold / stop.">
      <LoadView state={state} reload={reload}>
        {(data: WeeklyData) => {
          const running = data.ideas.filter((i) => i.status === "aktif" && !i.onHold);
          const active = running.filter((i) => stepIndexOf(i.currentStage) >= 2)
            .sort((a, b) => stepIndexOf(b.currentStage) - stepIndexOf(a.currentStage));
          const incoming = running.filter((i) => stepIndexOf(i.currentStage) < 2);
          const held = data.ideas.filter((i) => i.status === "aktif" && i.onHold);
          const openEscalations = data.openEscalations ?? [];
          const titleOf = (id: string) => data.ideas.find((i) => i.id === id)?.title ?? id;
          const today = todayWib();
          const stale = active.filter((i) => isStale(i, today));
          const decidedToday = data.ideas.filter((i) => (i.status === "aktif" && decisionsForMeeting(normalizeWorkplan(i.workplan).decisions, lastMeeting).length > 0)).length;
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
                    [`Diputuskan sejak ${formatTanggalId(lastMeeting)}`, `${decidedToday}/${running.length + held.length}`],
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
                      <Link href={`/bdpm/proyek/${i.id}`} className="link">{i.title}</Link>
                    </span>
                  ))}
                </section>
              ) : null}

              <FollowUpCard ready={data.ready} followUps={data.followUps} ideas={data.ideas} actor={data.actor} members={data.members} onChanged={refresh} />

              <ReminderCard ideas={data.ideas} escalations={openEscalations} followUps={data.followUps} members={data.members} />

              <NotulenCard data={data} actor={data.actor} followUps={data.followUps} members={data.members} />

              <section className="flex min-w-0 flex-col gap-3" aria-labelledby="weekly-aktif">
                <h2 id="weekly-aktif" className="text-lg font-bold">Proyek berjalan</h2>
                {active.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada proyek berjalan.</p>
                ) : (
                  active.map((idea) => <WeeklyProjectCard key={`${idea.id}-${idea.updatedAt}`} idea={idea} data={data} onSaved={refresh} />)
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
                  incoming.map((idea) => <WeeklyProjectCard key={`${idea.id}-${idea.updatedAt}`} idea={idea} data={data} onSaved={refresh} />)
                )}
              </section>

              <section className="flex min-w-0 flex-col gap-3" aria-labelledby="weekly-hold">
                <h2 id="weekly-hold" className="text-lg font-bold">Hold / dibukukan</h2>
                {held.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada proyek yang sedang hold.</p>
                ) : (
                  held.map((idea) => <WeeklyProjectCard key={`${idea.id}-${idea.updatedAt}`} idea={idea} data={data} onSaved={refresh} />)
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
                        <Link href={`/bdpm/proyek/${esc.ideaId}`} className="link">{titleOf(esc.ideaId)}</Link>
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
