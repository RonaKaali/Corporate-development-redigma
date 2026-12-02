"use client";

import { getBdpmApi } from "@/lib/bdpm/source";
import { canEdit } from "@/lib/bdpm/permissions";
import { todayWib } from "@/lib/bdpm/messages";
import type { Actor, IdeaDetail, Member, TaskStatus, BacklogStatus, RiskImpact, RiskStatus } from "@/lib/bdpm/types";
import { LoadView, useLoad, memberName } from "./common";
import { QuickForm } from "./quick-form";
import { StatusStepper } from "./status-stepper";

const RISK_STATUS: Record<string, string> = { terbuka: "Terbuka", baru: "Baru", tertutup: "Tertutup" };
const RISK_IMPACT: Record<string, string> = { rendah: "Rendah", sedang: "Sedang", tinggi: "Tinggi" };

export function BoardSection({ idea, actor, members, onSaved }: { idea: IdeaDetail; actor: Actor; members: Member[]; onSaved: () => void }) {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.board(idea.id), `board-${idea.id}-${idea.currentStage}`);
  const editable = canEdit("board", idea, actor);

  return (
    <section className="ocard" aria-labelledby="board-heading">
      <h2 id="board-heading" className="text-sm font-bold">
        Papan PM
      </h2>
      <div className="mt-3">
        <LoadView state={state} reload={reload}>
          {(data) => {
            const sprintOptions = [{ value: "", label: "Tanpa sprint" }, ...data.sprints.map((s) => ({ value: s.id, label: s.name }))];
            const backlogOptions = [{ value: "", label: "Tanpa backlog" }, ...data.backlog.map((b) => ({ value: b.id, label: b.title }))];
            const memberOptions = members.map((m) => ({ value: m.userId, label: m.displayName }));

            const backlogSteps = [
              { value: "backlog", label: "Backlog" },
              { value: "sprint", label: "Masuk sprint" },
              { value: "selesai", label: "Selesai" },
            ];

            const taskSteps = [
              { value: "belum", label: "Belum" },
              { value: "jalan", label: "Jalan" },
              { value: "selesai", label: "Selesai" },
            ];

            return (
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-bold uppercase text-muted-foreground">Sprint</h3>
                  {data.sprints.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada sprint.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {data.sprints.map((s) => (
                        <div key={s.id} className="flex flex-col gap-1 border-b border-border pb-2 text-sm">
                          <div className="font-semibold">{s.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {s.startsOn} – {s.endsOn}
                          </div>
                          <p className="whitespace-pre-wrap break-words">{s.goal}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {editable ? (
                    <QuickForm
                      prefix="sprint"
                      submitLabel="Tambah sprint"
                      onDone={() => {
                        reload();
                        onSaved();
                      }}
                      onSubmit={(vals) => api.addSprint(idea.id, { name: vals.name ?? "", startsOn: vals.startsOn ?? todayWib(), endsOn: vals.endsOn ?? todayWib(), goal: vals.goal ?? "" })}
                      fields={[
                        { name: "name", label: "Nama sprint", required: true },
                        { name: "startsOn", label: "Mulai", kind: "date", required: true, initial: todayWib() },
                        { name: "endsOn", label: "Selesai", kind: "date", required: true },
                        { name: "goal", label: "Tujuan sprint", kind: "textarea", required: true },
                      ]}
                    />
                  ) : null}
                </div>

                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-bold uppercase text-muted-foreground">Backlog</h3>
                  {data.backlog.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada backlog.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {data.backlog.map((b) => {
                        const sprintName = data.sprints.find((s) => s.id === b.sprintId)?.name;
                        return (
                          <div key={b.id} className="flex flex-col gap-1 border-b border-border pb-2 text-sm">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">{b.title}</span>
                              <StatusStepper
                                title={b.title}
                                steps={backlogSteps}
                                current={b.status}
                                disabled={!editable}
                                onMove={(next) =>
                                  api.updateBacklog(idea.id, b.id, {
                                    title: b.title,
                                    description: b.description ?? undefined,
                                    sprintId: b.sprintId,
                                    position: b.position,
                                    status: next as BacklogStatus,
                                  })
                                }
                                onDone={() => {
                                  reload();
                                  onSaved();
                                }}
                              />
                            </div>
                            {b.description ? <p className="whitespace-pre-wrap break-words">{b.description}</p> : null}
                            {sprintName ? <div className="text-xs text-muted-foreground">Sprint: {sprintName}</div> : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {editable ? (
                    <QuickForm
                      prefix="backlog"
                      submitLabel="Tambah backlog"
                      onDone={() => {
                        reload();
                        onSaved();
                      }}
                      onSubmit={(vals) =>
                        api.addBacklog(idea.id, {
                          title: vals.title ?? "",
                          description: vals.description || undefined,
                          sprintId: vals.sprintId || null,
                          position: data.backlog.length + 1,
                          status: (vals.status as BacklogStatus) || "backlog",
                        })
                      }
                      fields={[
                        { name: "title", label: "Judul", required: true },
                        { name: "description", label: "Deskripsi", kind: "textarea" },
                        { name: "sprintId", label: "Sprint", kind: "select", options: sprintOptions },
                        {
                          name: "status",
                          label: "Status",
                          kind: "select",
                          options: [
                            { value: "backlog", label: "Backlog" },
                            { value: "sprint", label: "Masuk sprint" },
                            { value: "selesai", label: "Selesai" },
                          ],
                        },
                      ]}
                    />
                  ) : null}
                </div>

                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-bold uppercase text-muted-foreground">Tugas</h3>
                  {data.tasks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada tugas.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {data.tasks.map((t) => (
                        <div key={t.id} className="flex flex-col gap-1 border-b border-border pb-2 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{t.title}</span>
                            <StatusStepper
                              title={t.title}
                              steps={taskSteps}
                              current={t.status}
                              disabled={!editable}
                              onMove={(next) =>
                                api.updateTask(idea.id, t.id, {
                                  title: t.title,
                                  backlogItemId: t.backlogItemId,
                                  picUserId: t.picUserId,
                                  dueOn: t.dueOn,
                                  status: next as TaskStatus,
                                })
                              }
                              onDone={() => {
                                reload();
                                onSaved();
                              }}
                            />
                          </div>
                          <div className="text-xs text-muted-foreground">
                            PIC: {memberName(t.picUserId, members)} · Tenggat: {t.dueOn ?? "-"}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {editable ? (
                    <QuickForm
                      prefix="task"
                      submitLabel="Tambah tugas"
                      onDone={() => {
                        reload();
                        onSaved();
                      }}
                      onSubmit={(vals) =>
                        api.addTask(idea.id, {
                          title: vals.title ?? "",
                          picUserId: vals.picUserId || null,
                          dueOn: vals.dueOn || null,
                          backlogItemId: vals.backlogItemId || null,
                          status: (vals.status as TaskStatus) || "belum",
                        })
                      }
                      fields={[
                        { name: "title", label: "Judul tugas", required: true },
                        { name: "picUserId", label: "PIC", kind: "select", options: memberOptions, initial: actor.userId },
                        { name: "dueOn", label: "Tenggat", kind: "date", required: true },
                        { name: "backlogItemId", label: "Backlog", kind: "select", options: backlogOptions },
                        {
                          name: "status",
                          label: "Status",
                          kind: "select",
                          options: [
                            { value: "belum", label: "Belum" },
                            { value: "jalan", label: "Jalan" },
                            { value: "selesai", label: "Selesai" },
                          ],
                        },
                      ]}
                    />
                  ) : null}
                </div>

                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-bold uppercase text-muted-foreground">Risiko</h3>
                  {data.risks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada risiko.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {data.risks.map((r) => (
                        <div key={r.id} className="flex flex-col gap-1 border-b border-border pb-2 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold whitespace-pre-wrap break-words">{r.description}</span>
                            <span className="badge badge-masalah">{RISK_STATUS[r.status] ?? r.status}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">Dampak: {RISK_IMPACT[r.impact] ?? r.impact}</div>
                          <p className="whitespace-pre-wrap break-words text-xs">Mitigasi: {r.mitigation}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {editable ? (
                    <QuickForm
                      prefix="risk"
                      submitLabel="Tambah risiko"
                      onDone={() => {
                        reload();
                        onSaved();
                      }}
                      onSubmit={(vals) =>
                        api.addRisk(idea.id, {
                          description: vals.description ?? "",
                          impact: (vals.impact as RiskImpact) || "sedang",
                          mitigation: vals.mitigation ?? "",
                          status: (vals.status as RiskStatus) || "terbuka",
                        })
                      }
                      fields={[
                        { name: "description", label: "Risiko", kind: "textarea", required: true },
                        {
                          name: "impact",
                          label: "Dampak",
                          kind: "select",
                          options: [
                            { value: "rendah", label: "Rendah" },
                            { value: "sedang", label: "Sedang" },
                            { value: "tinggi", label: "Tinggi" },
                          ],
                        },
                        { name: "mitigation", label: "Mitigasi", kind: "textarea", required: true },
                        {
                          name: "status",
                          label: "Status",
                          kind: "select",
                          options: [
                            { value: "terbuka", label: "Terbuka" },
                            { value: "baru", label: "Baru" },
                            { value: "tertutup", label: "Tertutup" },
                          ],
                        },
                      ]}
                    />
                  ) : null}
                </div>
              </div>
            );
          }}
        </LoadView>
      </div>
    </section>
  );
}
