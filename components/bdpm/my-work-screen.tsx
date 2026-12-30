"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { BdpmPage, LoadView, useLoad, type DashboardWithActor } from "@/components/bdpm/common";
import { FollowUpRow } from "@/components/bdpm/follow-ups";
import { QuickUpdateDialog } from "@/components/bdpm/quick-update-dialog";
import { ReminderCard } from "@/components/bdpm/reminder-card";
import { StopProposal } from "@/components/bdpm/stop-proposal";
import { DueChip, ProgressBar } from "@/components/bdpm/ui-bits";
import { isOk, type ApiResult, type BdpmApi } from "@/lib/bdpm/api";
import { buildMyWork, dueText } from "@/lib/bdpm/my-work";
import { stepIndexOf } from "@/lib/bdpm/ops";
import { memberShortName } from "@/lib/bdpm/people";
import { canEditProject, projectHref } from "@/lib/bdpm/project-access";
import { getBdpmApi } from "@/lib/bdpm/source";
import { PROJECT_STEPS, formatTanggalId, progressValue } from "@/lib/bdpm/tracker";
import { agendaMeeting, daysBetween, todayWib } from "@/lib/bdpm/workplan";
import type { FollowUp, IdeaSummary, Member, MyWorkResponse } from "@/lib/bdpm/types";

type MyData = DashboardWithActor & { members: Member[]; ready: boolean; followUps: FollowUp[]; work: MyWorkResponse };

async function loadMyWork(api: BdpmApi): Promise<ApiResult<MyData>> {
  const [dash, me, members, followUps, work] = await Promise.all([api.dashboard(), api.me(), api.members(), api.listFollowUps(), api.myWork()]);
  if (!isOk(dash)) return dash;
  if (!isOk(me)) return me;
  if (!isOk(members)) return members;
  if (!isOk(followUps)) return followUps;
  if (!isOk(work)) return work;
  return { ...dash, actor: me.actor, members: members.members, ready: followUps.ready, followUps: followUps.followUps, work };
}

function Group({ id, title, count, tone = "badge-netral", children }: { id: string; title: string; count: number; tone?: string; children: ReactNode }) {
  return (
    <section className="ocard min-w-0" aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-2 text-base font-bold">
        {title} <span className={`badge ${count ? tone : "badge-netral"}`}>{count}</span>
      </h2>
      {children}
    </section>
  );
}

/** Halaman pertama setelah masuk: semua yang ditunggu dari orang yang membuka. */
export function MyWorkScreen() {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => loadMyWork(api), "tugasku");
  const [updating, setUpdating] = useState<IdeaSummary | null>(null);
  const today = todayWib();
  const meeting = agendaMeeting(today);
  const left = daysBetween(today, meeting);
  const when = left === 0 ? "hari ini" : left === 1 ? "besok" : formatTanggalId(meeting);

  return (
    <BdpmPage title="Tugasku" subtitle={`Yang ditunggu darimu. Weekly berikutnya ${when}, Kamis jam 12.00 WIB.`}>
      <LoadView state={state} reload={reload}>
        {(data: MyData) => {
          const { actor, members } = data;
          const work = buildMyWork({ actor, ideas: data.ideas, escalations: data.openEscalations ?? [], followUps: data.followUps, work: data.work, today });
          const waiting = work.decisions.length + work.todos.length + work.updates.length;
          return (
            <div className="flex min-w-0 flex-col gap-5">
              <section className="hero">
                <p className="text-sm font-medium text-white/80">Halo, {memberShortName(actor)}</p>
                <h2 className="mt-1 text-2xl font-extrabold">{waiting ? `${waiting} hal menunggu kamu` : "Tidak ada yang menunggu kamu"}</h2>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {([["Keputusan", work.decisions.length], ["Tugas", work.todos.length], ["Update proyek", work.updates.length]] as const).map(([label, value]) => (
                    <div key={label} className="stat">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-white/70">{label}</span>
                      <span className="text-2xl font-extrabold">{value}</span>
                    </div>
                  ))}
                </div>
              </section>

              {left === 1 && actor.roles.length > 0 ? (
                <ReminderCard ideas={data.ideas} escalations={data.openEscalations ?? []} followUps={data.followUps} members={members} />
              ) : null}

              {work.decisions.length ? (
                <Group id="tugasku-keputusan" title="Perlu keputusanmu" count={work.decisions.length} tone="badge-masalah">
                  <ul className="mt-1 flex flex-col divide-y divide-slate-100">
                    {work.decisions.map((d) => (
                      <li key={d.key} className="flex min-w-0 flex-col gap-1.5 py-2.5 text-sm">
                        <Link href={d.href} className="link font-bold break-words">{d.idea.title}</Link>
                        {d.kind === "stop" ? (
                          <StopProposal idea={d.idea} actor={actor} onDone={reload} />
                        ) : (
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 flex-1 basis-56 break-words text-slate-700">{d.text}</span>
                            <Link href={d.href} className="btn-line">Buka dan putuskan</Link>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </Group>
              ) : null}

              <Group id="tugasku-tugas" title="Tugas" count={work.todos.length} tone={work.todos.some((t) => t.dueOn && t.dueOn < today) ? "badge-masalah" : "badge-proses"}>
                {work.todos.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Tidak ada tugas terbuka atas namamu.</p> : null}
                <ul className="mt-1 flex flex-col divide-y divide-slate-100">
                  {work.todos.map((t) =>
                    t.followUp ? (
                      <FollowUpRow key={t.key} followUp={t.followUp} idea={t.idea} actor={actor} members={members} showOwner={false} onChanged={reload} />
                    ) : (
                      <li key={t.key} className="flex min-w-0 flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
                        <span className="min-w-0 flex-1 basis-56">
                          <span className="block break-words font-semibold text-slate-900">{t.title}</span>
                          <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                            {t.dueOn ? <span className={t.dueOn < today ? "font-bold text-red-600" : ""}>Tenggat {dueText(t.dueOn, today)}</span> : <span>Tanpa tenggat</span>}
                            {t.idea ? <span>{t.idea.title}</span> : null}
                          </span>
                        </span>
                        {t.idea ? <Link href={`${projectHref(t.idea.id)}?tab=pm`} className="btn-line">Buka di proyek</Link> : null}
                      </li>
                    ),
                  )}
                </ul>
              </Group>

              <Group id="tugasku-update" title="Update yang ditunggu" count={work.updates.length} tone="badge-proses">
                {work.updates.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Semua proyekmu sudah di-update minggu ini.</p> : null}
                <ul className="mt-1 flex flex-col divide-y divide-slate-100">
                  {work.updates.map(({ idea, text }) => (
                    <li key={idea.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <span className="min-w-0 flex-1 basis-56">
                        <Link href={projectHref(idea.id)} className="link font-bold break-words">{idea.title}</Link>
                        <span className="block text-xs text-muted-foreground">{text}</span>
                      </span>
                      {canEditProject(idea, actor) ? (
                        <button type="button" className="btn-yellow" onClick={() => setUpdating(idea)}>Tulis update</button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Kamu PIC-nya, tapi belum ditunjuk sebagai PM. Minta atasan menunjukmu.</span>
                      )}
                    </li>
                  ))}
                </ul>
              </Group>

              <Group id="tugasku-proyek" title="Proyekmu" count={work.projects.length}>
                {work.projects.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Belum ada proyek atau ide yang kamu pegang.</p> : null}
                <ul className="mt-1 flex flex-col divide-y divide-slate-100">
                  {work.projects.map((idea) => (
                    <li key={idea.id} className="grid min-w-0 gap-1 py-2.5 text-sm sm:grid-cols-[minmax(0,1fr)_200px] sm:items-center sm:gap-4">
                      <span className="min-w-0">
                        <Link href={projectHref(idea.id)} className="link font-bold break-words">{idea.title}</Link>
                        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {PROJECT_STEPS[stepIndexOf(idea.currentStage)]?.label}
                          {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
                          <DueChip targetOn={idea.targetOn} today={today} active={!idea.onHold} />
                        </span>
                      </span>
                      {stepIndexOf(idea.currentStage) >= 2 ? <ProgressBar value={progressValue(idea)} /> : null}
                    </li>
                  ))}
                </ul>
              </Group>

              {updating ? <QuickUpdateDialog idea={updating} onClose={() => setUpdating(null)} onSaved={() => { setUpdating(null); reload(); }} /> : null}
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
