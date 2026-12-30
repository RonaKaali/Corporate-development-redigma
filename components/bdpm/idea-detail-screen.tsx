"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { isOk, type ApiResult } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { visibleFrom } from "@/lib/bdpm/permissions";
import { BOARD_STAGES, DECISION_LABELS, ROLE_LABELS, STATUS_LABELS, stageTitle } from "@/lib/bdpm/labels";
import { PROJECT_STEPS, progressValue } from "@/lib/bdpm/tracker";
import { stepIndexOf, type DetailTabKey } from "@/lib/bdpm/ops";
import { normalizeWorkplan, pendingStop, todayWib } from "@/lib/bdpm/workplan";
import { DueChip, PicChips, ProgressBar } from "./ui-bits";
import type { Actor, IdeaDetail, Member, Stage } from "@/lib/bdpm/types";
import { BdpmPage, LoadView, RagBadge, useLoad, memberName } from "./common";
import { ReadList } from "./quick-form";
import { formatWibTime } from "@/lib/bdpm/messages";
import { StageActions } from "@/components/bdpm/stage-actions";
import { InterviewSection, ScqaSection, ProgramDocSection } from "./bd-sections";
import { BoardSection } from "./pm-board";
import { MonitoringSection } from "./pm-monitoring";
import { ScopeChangeSection } from "./pm-scope";
import { EscalationSection, ClosingSection } from "./pm-closing";
import { ObjectivePanel } from "./objective-panel";
import { WorkplanPanel } from "./workplan-panel";
import { MeetingsPanel } from "./meetings-panel";
import { ProjectFollowUps } from "./follow-ups";
import { StopProposal } from "./stop-proposal";
import { DeleteProjectButton, EditProjectButton } from "./project-actions";
import { canDeleteProject, canEditProject } from "@/lib/bdpm/project-access";

function TransitionHistory({ id, version, members }: { id: string; version: number; members: Member[] }) {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.transitions(id), `tr-${id}-${version}`);

  return (
    <section className="ocard" aria-labelledby="transitions-heading">
      <h2 id="transitions-heading" className="text-sm font-bold">
        Riwayat tahap
      </h2>
      <div className="mt-3">
        <LoadView state={state} reload={reload}>
          {(data) =>
            data.transitions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada perpindahan tahap.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {data.transitions.slice().reverse().map((t) => (
                  <div key={t.id} className="flex flex-col gap-1 border-b border-border pb-2 text-sm">
                    <div className="font-semibold">
                      {stageTitle(t.fromStage)} → {stageTitle(t.toStage)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {DECISION_LABELS[t.decision]} · {ROLE_LABELS[t.deciderRole]} · {memberName(t.deciderId, members)}
                    </div>
                    {t.reason ? <p className="whitespace-pre-wrap break-words">{t.reason}</p> : null}
                    <div className="text-xs text-muted-foreground">{formatWibTime(t.createdAt)}</div>
                  </div>
                ))}
              </div>
            )
          }
        </LoadView>
      </div>
    </section>
  );
}

function flashCard(headingId: string) {
  const heading = document.getElementById(headingId);
  const card = heading?.closest("section") ?? heading;
  if (!card) return;
  card.scrollIntoView({ behavior: "smooth", block: "start" });
  card.classList.add("focus-flash");
  window.setTimeout(() => card.classList.remove("focus-flash"), 2600);
}

type DetailTab = DetailTabKey;

const TABS: { key: DetailTab; label: string }[] = [
  { key: "ringkasan", label: "Ringkasan" },
  { key: "kerja", label: "Rencana kerja" },
  { key: "notulensi", label: "Notulensi" },
  { key: "bd", label: "Dokumen BD" },
  { key: "pm", label: "Eksekusi PM" },
  { key: "riwayat", label: "Riwayat tahap" },
];

/** Lima langkah besar, dengan tahap rinci di bawahnya (centang = sudah lewat). */
function StepRail({ idea }: { idea: IdeaDetail }) {
  const stageIndex = BOARD_STAGES.indexOf(idea.currentStage);
  const all: Stage[] = [...BOARD_STAGES, "selesai"];
  const currentBig = stepIndexOf(idea.currentStage);
  return (
    <ol className="flex flex-col gap-3">
      {PROJECT_STEPS.map((step, i) => {
        const state = idea.status === "selesai" || i < currentBig ? "done" : i === currentBig ? "now" : "next";
        return (
          <li key={step.label} className="flex gap-3">
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                state === "done" ? "bg-emerald-500 text-white" : state === "now" ? "bg-[#07569D] text-white ring-4 ring-sky-100" : "bg-slate-100 text-slate-400"
              }`}
            >
              {state === "done" ? "✓" : i + 1}
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-bold ${state === "next" ? "text-slate-400" : "text-slate-800"}`}>{step.label}</span>
              <span className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                {step.stages.filter((st) => all.includes(st)).map((st) => {
                  const idx = all.indexOf(st);
                  const isCurrent = st === idea.currentStage;
                  const isPast = idea.status === "selesai" || (stageIndex >= 0 && idx < stageIndex);
                  return (
                    <span
                      key={st}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`text-[11.5px] ${isCurrent ? "font-bold text-[#07569D]" : isPast ? "text-emerald-700" : "text-slate-400"}`}
                    >
                      {isPast ? "✓ " : isCurrent ? "▶ " : ""}
                      {stageTitle(st)}
                    </span>
                  );
                })}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ProjectHeader({ idea, members, actions }: { idea: IdeaDetail; members: Member[]; actions?: ReactNode }) {
  const today = todayWib();
  const big = PROJECT_STEPS[stepIndexOf(idea.currentStage)]?.label;
  return (
    <section className="ocard min-w-0" aria-labelledby="idea-header-heading">
      <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`badge ${idea.status === "selesai" ? "badge-selesai" : idea.status === "tidak_dilanjutkan" ? "badge-masalah" : "badge-baru"}`}>
          {STATUS_LABELS[idea.status]}
        </span>
        {big ? <span className="badge badge-netral">{big === stageTitle(idea.currentStage) ? big : `${big} · ${stageTitle(idea.currentStage)}`}</span> : null}
        {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
        <RagBadge rag={idea.rag} />
      </div>
      {actions ? <div className="flex flex-wrap items-start gap-2">{actions}</div> : null}
      </div>
      <h2 id="idea-header-heading" className="mt-2 text-2xl font-extrabold break-words text-slate-900">{idea.title}</h2>
      <p className="whitespace-pre-wrap break-words text-sm text-slate-600">{idea.summary}</p>
      <div className="mt-3 grid min-w-0 gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">PIC</p>
          <div className="mt-1"><PicChips value={idea.picName} /></div>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Target</p>
          <div className="mt-1">{idea.targetOn ? <DueChip targetOn={idea.targetOn} today={today} active={idea.status === "aktif" && !idea.onHold} /> : <span className="text-sm">—</span>}</div>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Progress</p>
          <div className="mt-1.5"><ProgressBar value={progressValue(idea)} /></div>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Pengusul</p>
          <p className="mt-1 truncate text-sm" title={idea.proposer.name}>{idea.proposer.name}</p>
        </div>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-[#07569D]">Detail pengusul & penanggung jawab</summary>
        <div className="mt-3">
          <ReadList
            items={[
              ["Kontak", idea.proposer.contact],
              ["Organisasi", idea.proposer.organization],
              ["Catatan pengusul", idea.proposer.notes],
              ["BD", memberName(idea.bdId, members)],
              ["Atasan", memberName(idea.atasanId, members)],
              ["PM", memberName(idea.pmId, members) === "-" ? "Belum ditunjuk" : memberName(idea.pmId, members)],
            ]}
          />
        </div>
      </details>
    </section>
  );
}

export function IdeaDetailScreen({
  id,
  startEditing = false,
  initialTab = "ringkasan",
  focusId,
}: {
  id: string;
  startEditing?: boolean;
  initialTab?: DetailTab;
  /** id judul kartu yang langsung disorot (dari tombol "Perlu tindakan"). */
  focusId?: string;
}) {
  const api = getBdpmApi();
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const focused = useRef(false);
  const [editing, setEditing] = useState(startEditing);
  const router = useRouter();

  const { state, reload } = useLoad(async (): Promise<ApiResult<{ idea: IdeaDetail; actor: Actor; members: Member[] }>> => {
    const [ideaRes, meRes, membersRes] = await Promise.all([api.getIdea(id), api.me(), api.members()]);
    if (!isOk(ideaRes)) return ideaRes;
    if (!isOk(meRes)) return meRes;
    if (!isOk(membersRes)) return membersRes;
    return { status: "ok", idea: ideaRes.idea, actor: meRes.actor, members: membersRes.members };
  }, `${id}-${version}`);

  const refresh = () => setVersion((v) => v + 1);

  /** Buka form edit di kartu "Objective proyek" (satu-satunya tempat mengedit) dan gulir ke sana. */
  const openEdit = () => {
    setTab("ringkasan");
    setEditing(true);
    window.setTimeout(() => flashCard("objective-heading"), 80);
  };

  // Tombol tindakan dashboard / Edit di daftar proyek: gulir ke kartu yang dimaksud lalu sorot sebentar.
  const loaded = state.kind === "ok";
  const target = focusId ?? (startEditing ? "objective-heading" : undefined);
  useEffect(() => {
    if (!loaded || !target || focused.current) return;
    focused.current = true;
    const timer = window.setTimeout(() => flashCard(target), 150);
    return () => window.clearTimeout(timer);
  }, [loaded, target]);

  return (
    <BdpmPage title="Detail proyek" back={{ href: "/bdpm/proyek", label: "Kembali ke daftar proyek" }}>
      <LoadView state={state} reload={reload}>
        {({ idea, actor, members }) => {
          const showBd = visibleFrom("scqa", idea.currentStage) || !!idea.scqa || visibleFrom("programDoc", idea.currentStage) || !!idea.programDoc;
          const showPm = visibleFrom("board", idea.currentStage);
          return (
            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="flex min-w-0 flex-col gap-5">
                <ProjectHeader
                  idea={idea}
                  members={members}
                  actions={
                    <>
                      {canEditProject(idea, actor) ? <EditProjectButton onClick={openEdit} /> : null}
                      {canDeleteProject(actor) ? (
                        <DeleteProjectButton ideaId={idea.id} title={idea.title} onDeleted={() => router.replace("/bdpm/proyek?dihapus=1")} />
                      ) : null}
                    </>
                  }
                />

                {idea.status === "aktif" && pendingStop(normalizeWorkplan(idea.workplan).decisions) ? (
                  <section id="usul-stop" className="rounded-2xl">
                    <StopProposal idea={idea} actor={actor} onDone={refresh} />
                  </section>
                ) : null}

                <div role="tablist" aria-label="Bagian detail proyek" className="flex gap-1 overflow-x-auto rounded-2xl bg-white/70 p-1 shadow-sm ring-1 ring-slate-200">
                  {TABS.map((t) => (
                    <button
                      key={t.key}
                      role="tab"
                      type="button"
                      aria-selected={tab === t.key}
                      onClick={() => setTab(t.key)}
                      className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                        tab === t.key ? "bg-[#07569D] text-white shadow" : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div role="tabpanel" className="flex min-w-0 flex-col gap-5">
                  {tab === "ringkasan" ? (
                    <>
                      {idea.rejectionNotice ? (
                        <section className="ocard" aria-labelledby="rejection-heading">
                          <h2 id="rejection-heading" className="text-sm font-bold text-danger">Ide tidak dilanjutkan</h2>
                          <p className="whitespace-pre-wrap break-words text-sm">{idea.rejectionNotice.body}</p>
                          <p className="text-xs text-muted-foreground">
                            Dicatat untuk {idea.rejectionNotice.recipientName} ({idea.rejectionNotice.recipientContact}), belum dikirim.
                          </p>
                        </section>
                      ) : null}
                      <ObjectivePanel
                        idea={idea}
                        members={members}
                        canEdit={canEditProject(idea, actor)}
                        editing={editing}
                        onEditingChange={setEditing}
                        onSaved={refresh}
                      />
                      <WorkplanPanel idea={idea} canEdit={canEditProject(idea, actor)} canPropose={actor.roles.includes("bd")} isAtasan={actor.roles.includes("atasan")} onSaved={refresh} part="ringkasan" />
                    </>
                  ) : null}
                  {tab === "kerja" ? <WorkplanPanel idea={idea} canEdit={canEditProject(idea, actor)} canPropose={actor.roles.includes("bd")} onSaved={refresh} part="kerja" /> : null}
                  {tab === "notulensi" ? (
                    <>
                      <ProjectFollowUps idea={idea} actor={actor} members={members} />
                      <MeetingsPanel key={`m-${idea.updatedAt}`} idea={idea} canEdit={canEditProject(idea, actor)} onSaved={refresh} />
                    </>
                  ) : null}
                  {tab === "bd" ? (
                    <>
                      <InterviewSection idea={idea} actor={actor} members={members} onSaved={refresh} />
                      {visibleFrom("scqa", idea.currentStage) || idea.scqa ? <ScqaSection idea={idea} actor={actor} members={members} onSaved={refresh} /> : null}
                      {visibleFrom("programDoc", idea.currentStage) || idea.programDoc ? <ProgramDocSection idea={idea} actor={actor} members={members} onSaved={refresh} /> : null}
                      {!showBd ? <p className="text-sm text-muted-foreground">SCQA & dokumen program muncul setelah ide lolos saring.</p> : null}
                    </>
                  ) : null}
                  {tab === "pm" ? (
                    showPm ? (
                      <>
                        <BoardSection idea={idea} actor={actor} members={members} onSaved={refresh} />
                        {visibleFrom("scope", idea.currentStage) ? <ScopeChangeSection idea={idea} actor={actor} onSaved={refresh} /> : null}
                        {visibleFrom("monitoring", idea.currentStage) ? (
                          <>
                            <MonitoringSection idea={idea} actor={actor} members={members} onSaved={refresh} />
                            <EscalationSection idea={idea} actor={actor} members={members} onSaved={refresh} />
                          </>
                        ) : null}
                        {visibleFrom("closing", idea.currentStage) ? <ClosingSection idea={idea} actor={actor} members={members} onSaved={refresh} /> : null}
                      </>
                    ) : (
                      <section className="ocard">
                        <p className="text-sm text-muted-foreground">Board, sprint, monitoring & penutupan PM muncul mulai tahap Perencanaan.</p>
                      </section>
                    )
                  ) : null}
                  {tab === "riwayat" ? <TransitionHistory id={id} version={version} members={members} /> : null}
                </div>
              </div>

              <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-4 lg:self-start">
                <section className="ocard" aria-labelledby="actions-heading">
                  <h2 id="actions-heading" className="text-base font-bold">Aksi tahap</h2>
                  <div className="mt-2">
                    <StageActions idea={idea} onDone={refresh} />
                  </div>
                </section>
                <section className="ocard" aria-labelledby="stage-heading">
                  <h2 id="stage-heading" className="text-base font-bold">Lima langkah proyek</h2>
                  <div className="mt-3">
                    {idea.status === "tidak_dilanjutkan" ? (
                      <p className="badge badge-masalah">Berhenti di {stageTitle(idea.latestTransition?.fromStage ?? "wawancara")}</p>
                    ) : (
                      <StepRail idea={idea} />
                    )}
                  </div>
                </section>
              </aside>
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
