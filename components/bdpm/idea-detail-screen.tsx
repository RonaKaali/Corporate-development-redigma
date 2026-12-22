"use client";

import { useState } from "react";
import { isOk, type ApiResult } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { visibleFrom } from "@/lib/bdpm/permissions";
import { BOARD_STAGES, DECISION_LABELS, ROLE_LABELS, STATUS_LABELS, stageTitle } from "@/lib/bdpm/labels";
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

export function IdeaDetailScreen({ id }: { id: string }) {
  const api = getBdpmApi();
  const [version, setVersion] = useState(0);

  const { state, reload } = useLoad(async (): Promise<ApiResult<{ idea: IdeaDetail; actor: Actor; members: Member[] }>> => {
    const [ideaRes, meRes, membersRes] = await Promise.all([api.getIdea(id), api.me(), api.members()]);
    if (!isOk(ideaRes)) return ideaRes;
    if (!isOk(meRes)) return meRes;
    if (!isOk(membersRes)) return membersRes;
    return { status: "ok", idea: ideaRes.idea, actor: meRes.actor, members: membersRes.members };
  }, `${id}-${version}`);

  const refresh = () => setVersion((v) => v + 1);

  return (
    <BdpmPage title="Detail ide" back={{ href: "/bdpm/pipeline", label: "Kembali ke pipeline" }}>
      <LoadView state={state} reload={reload}>
        {({ idea, actor, members }) => {
          const stageIndex = BOARD_STAGES.indexOf(idea.currentStage);

          return (
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="flex flex-col gap-4 min-w-0 order-1">
                <section className="ocard" aria-labelledby="idea-header-heading">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold">{STATUS_LABELS[idea.status]}</span>
                    <RagBadge rag={idea.rag} />
                  </div>
                  <h2 id="idea-header-heading" className="mt-2 text-lg font-bold break-words">
                    {idea.title}
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{idea.summary}</p>
                  <div className="mt-4 border-t border-border pt-3">
                    <ReadList
                      items={[
                        ["Pengusul", idea.proposer.name],
                        ["Kontak", idea.proposer.contact],
                        ["Organisasi", idea.proposer.organization],
                        ["Catatan pengusul", idea.proposer.notes],
                        ["BD", memberName(idea.bdId, members)],
                        ["Atasan", memberName(idea.atasanId, members)],
                        ["PM", memberName(idea.pmId, members) === "-" ? "Belum ditunjuk" : memberName(idea.pmId, members)],
                      ]}
                    />
                  </div>
                </section>


                <ObjectivePanel idea={idea} onSaved={refresh} />
                <WorkplanPanel idea={idea} onSaved={refresh} />

                {idea.rejectionNotice ? (
                  <section className="ocard" aria-labelledby="rejection-heading">
                    <h2 id="rejection-heading" className="text-sm font-bold text-danger">
                      Ide tidak dilanjutkan
                    </h2>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm">{idea.rejectionNotice.body}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Dicatat untuk {idea.rejectionNotice.recipientName} ({idea.rejectionNotice.recipientContact}), belum dikirim.
                    </p>
                  </section>
                ) : null}
              </div>

              <aside className="flex flex-col gap-4 min-w-0 order-2 lg:row-span-2 lg:col-start-2 lg:row-start-1">
                <section className="ocard" aria-labelledby="stage-heading">
                  <h2 id="stage-heading" className="text-sm font-bold">
                    Tahap
                  </h2>
                  <div className="mt-3">
                    {idea.status === "tidak_dilanjutkan" ? (
                      <p className="badge badge-masalah text-xs">Berhenti di {stageTitle(idea.latestTransition?.fromStage ?? "wawancara")}</p>
                    ) : (
                      <ol className="flex flex-col gap-2">
                        {[...BOARD_STAGES, "selesai"].map((st, idx) => {
                          const isCurrent = st === idea.currentStage;
                          const isPast = stageIndex > idx;
                          return (
                            <li key={st} className={`text-xs ${isCurrent ? "font-bold text-link" : "text-muted-foreground"}`} aria-current={isCurrent ? "step" : undefined}>
                              {isPast ? "✓ " : ""}
                              {stageTitle(st as Stage)}
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                </section>

                <section className="ocard" aria-labelledby="actions-heading">
                  <h2 id="actions-heading" className="text-sm font-bold">
                    Aksi tahap
                  </h2>
                  <div className="mt-3">
                    <StageActions idea={idea} onDone={refresh} />
                  </div>
                </section>

                <TransitionHistory id={id} version={version} members={members} />
              </aside>

              <div className="flex flex-col gap-4 min-w-0 order-3 lg:col-start-1">
                <InterviewSection idea={idea} actor={actor} members={members} onSaved={refresh} />
                {(visibleFrom("scqa", idea.currentStage) || idea.scqa) ? <ScqaSection idea={idea} actor={actor} members={members} onSaved={refresh} /> : null}
                {(visibleFrom("programDoc", idea.currentStage) || idea.programDoc) ? <ProgramDocSection idea={idea} actor={actor} members={members} onSaved={refresh} /> : null}
                {visibleFrom("board", idea.currentStage) ? <BoardSection idea={idea} actor={actor} members={members} onSaved={refresh} /> : null}
                {visibleFrom("scope", idea.currentStage) ? <ScopeChangeSection idea={idea} actor={actor} onSaved={refresh} /> : null}
                {visibleFrom("monitoring", idea.currentStage) ? (
                  <>
                    <MonitoringSection idea={idea} actor={actor} members={members} onSaved={refresh} />
                    <EscalationSection idea={idea} actor={actor} members={members} onSaved={refresh} />
                  </>
                ) : null}
                {visibleFrom("closing", idea.currentStage) ? <ClosingSection idea={idea} actor={actor} members={members} onSaved={refresh} /> : null}
              </div>
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
