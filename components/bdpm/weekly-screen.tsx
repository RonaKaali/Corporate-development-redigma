"use client";

import Link from "next/link";
import { BdpmPage, LoadView, RagBadge, StageBadge, useLoad } from "@/components/bdpm/common";
import { getBdpmApi } from "@/lib/bdpm/source";
import { formatTanggalId, picLabel, progressValue } from "@/lib/bdpm/tracker";
import { PRIORITY_LABELS } from "@/lib/bdpm/labels";
import type { DashboardResponse, IdeaSummary } from "@/lib/bdpm/types";
import {
  HANDOVER_LABELS,
  currentStepIndex,
  handoverStatus,
  lastUpdateOn,
  needsFollowUp,
  nextWeeklyMeeting,
  normalizeWorkplan,
  sortedUpdates,
  todayWib,
} from "@/lib/bdpm/workplan";

function WeeklyProjectCard({ idea, data }: { idea: IdeaSummary; data: DashboardResponse }) {
  const weekly = data.weekly?.find((w) => w.ideaId === idea.id)?.report;
  const progress = progressValue(idea);
  const wp = normalizeWorkplan(idea.workplan);
  const today = todayWib();
  const stepIdx = currentStepIndex(wp.steps);
  const lastUpdate = sortedUpdates(wp.updates)[0];
  const stale = idea.status === "aktif" && !idea.onHold && needsFollowUp(wp, today);
  const inMonitoring = idea.currentStage === "pemantauan" || idea.currentStage === "penutupan";
  return (
    <article className="ocard flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/bdpm/ide/${idea.id}`} className="link font-bold break-words">
          {idea.title}
        </Link>
        <StageBadge stage={idea.currentStage} />
        <RagBadge rag={idea.rag} />
        {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
        {stale ? <span className="badge badge-masalah">Perlu follow-up</span> : null}
      </div>
      <p className="text-xs text-muted-foreground">
        PIC: {picLabel(idea) ?? "—"} · Progress: {progress == null ? "—" : `${progress}%`} · Target:{" "}
        {formatTanggalId(idea.targetOn)} · Prioritas: {idea.priority ? PRIORITY_LABELS[idea.priority] : "—"}
      </p>
      {idea.onHold ? (
        <p className="text-sm">
          <span className="font-semibold">Alasan hold:</span> {wp.holdReason || "belum dicatat"}
          {wp.holdDecidedBy ? ` · diputuskan ${wp.holdDecidedBy}` : ""}
          {wp.holdSince ? ` · sejak ${formatTanggalId(wp.holdSince)}` : ""}
        </p>
      ) : null}
      {wp.objectiveStatement ? (
        <p className="text-sm"><span className="font-semibold">Objektif:</span> {wp.objectiveStatement}</p>
      ) : null}
      {wp.steps.length > 0 ? (
        <p className="text-sm">
          <span className="font-semibold">Langkah sekarang:</span>{" "}
          {stepIdx === -1 ? "semua langkah selesai" : `${stepIdx + 1}/${wp.steps.length} — ${wp.steps[stepIdx].title}`}
        </p>
      ) : null}
      <p className="text-sm">
        <span className="font-semibold">Update terakhir:</span>{" "}
        {lastUpdate ? `${formatTanggalId(lastUpdate.on)} (${lastUpdate.by}) — ${lastUpdate.note}` : "belum ada update progres"}
      </p>
      {inMonitoring ? (
        <p className="text-sm">
          <span className="font-semibold">Serah terima:</span> {HANDOVER_LABELS[handoverStatus(wp.handover, today)]}
        </p>
      ) : null}
      {weekly ? (
        <div className="flex flex-col gap-1 text-sm">
          <p><span className="font-semibold">Selesai minggu ini:</span> {weekly.done || "—"}</p>
          <p><span className="font-semibold">Berikutnya:</span> {weekly.next || "—"}</p>
          <p><span className="font-semibold">Blocker:</span> {weekly.blockers || "Tidak ada blocker tercatat."}</p>
          <p className="text-xs text-muted-foreground">Laporan minggu mulai {formatTanggalId(weekly.weekStart)}</p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Belum ada weekly report untuk proyek ini.</p>
      )}
    </article>
  );
}

/** Agenda weekly follow-up Corporate Development: Kamis 12.00–13.00. */
export function WeeklyScreen() {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.dashboard(), "weekly");

  return (
    <BdpmPage title="Weekly follow-up">
      <LoadView state={state} reload={reload}>
        {(data: DashboardResponse) => {
          const active = data.ideas.filter((i) => i.status === "aktif" && !i.onHold);
          const held = data.ideas.filter((i) => i.status === "aktif" && i.onHold);
          const openEscalations = data.openEscalations ?? [];
          const titleOf = (id: string) => data.ideas.find((i) => i.id === id)?.title ?? id;
          const today = todayWib();
          const stale = active.filter((i) => needsFollowUp(normalizeWorkplan(i.workplan), today));
          const meeting = nextWeeklyMeeting();
          return (
            <div className="flex min-w-0 flex-col gap-4">
              <section className="ocard flex min-w-0 flex-col gap-1" aria-labelledby="weekly-agenda">
                <h2 id="weekly-agenda" className="text-sm font-bold">
                  Agenda Kamis 12.00–13.00 WIB · berikutnya {formatTanggalId(meeting)}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Follow-up tiap proyek aktif: progress, blocker, lalu keputusan lanjut / stop / hold.
                  Proyek selesai berarti sudah diserah ke user/tim sales, bukan masih dipegang Corporate Development.
                </p>
                <p className="text-sm">
                  {active.length} proyek aktif · {held.length} hold · {openEscalations.length} keputusan menunggu ·{" "}
                  {stale.length} perlu follow-up (tanpa update &gt; 7 hari)
                </p>
                {stale.length > 0 ? (
                  <p className="text-sm">
                    <span className="font-semibold">Tanya dulu:</span>{" "}
                    {stale.map((i, n) => (
                      <span key={i.id}>
                        {n > 0 ? ", " : ""}
                        <Link href={`/bdpm/ide/${i.id}`} className="link">{i.title}</Link>
                        {lastUpdateOn(normalizeWorkplan(i.workplan)) ? "" : " (belum pernah update)"}
                      </span>
                    ))}
                  </p>
                ) : null}
              </section>

              <section className="flex min-w-0 flex-col gap-2" aria-labelledby="weekly-aktif">
                <h2 id="weekly-aktif" className="text-sm font-bold">Proyek aktif</h2>
                {active.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada proyek aktif.</p>
                ) : (
                  active.map((idea) => <WeeklyProjectCard key={idea.id} idea={idea} data={data} />)
                )}
              </section>

              <section className="flex min-w-0 flex-col gap-2" aria-labelledby="weekly-hold">
                <h2 id="weekly-hold" className="text-sm font-bold">Hold / dibukukan</h2>
                {held.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Tidak ada proyek yang sedang hold.</p>
                ) : (
                  held.map((idea) => <WeeklyProjectCard key={idea.id} idea={idea} data={data} />)
                )}
              </section>

              <section className="ocard flex min-w-0 flex-col gap-2" aria-labelledby="weekly-keputusan">
                <h2 id="weekly-keputusan" className="text-sm font-bold">Keputusan menunggu</h2>
                {openEscalations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Tidak ada eskalasi terbuka yang tercatat. Keputusan lanjut/stop/hold tetap dibahas per proyek di atas.
                  </p>
                ) : (
                  openEscalations.map((esc) => (
                    <div key={esc.id} className="border-b border-border pb-2 text-sm last:border-b-0">
                      <Link href={`/bdpm/ide/${esc.ideaId}`} className="link font-semibold">{titleOf(esc.ideaId)}</Link>
                      <p className="break-words">{esc.question}</p>
                    </div>
                  ))
                )}
              </section>
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
