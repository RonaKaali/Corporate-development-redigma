"use client";

import { getBdpmApi } from "@/lib/bdpm/source";
import { canDecideEscalation, canEdit } from "@/lib/bdpm/permissions";
import { escalationStageMessage, formatWibTime } from "@/lib/bdpm/messages";
import type { Actor, IdeaDetail, Member } from "@/lib/bdpm/types";
import { LoadView, useLoad, useSubmit, FormError, memberName } from "./common";
import { QuickForm, ReadList } from "./quick-form";


export function EscalationSection({ idea, actor, members, onSaved }: { idea: IdeaDetail; actor: Actor; members: Member[]; onSaved: () => void }) {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.escalations(idea.id), `esc-${idea.id}-${idea.currentStage}`);

  return (
    <section className="ocard" aria-labelledby="escalation-heading">
      <h2 id="escalation-heading" className="text-sm font-bold">
        Eskalasi
      </h2>
      <div className="mt-3 flex flex-col gap-3">
        <LoadView state={state} reload={reload}>
          {(data) => (
            <>
              {data.escalations.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada eskalasi.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {data.escalations.map((e) => {
                    const canDecide = canDecideEscalation(idea, actor, e);
                    return (
                      <div key={e.id} className="flex flex-col gap-2 border-b border-border pb-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="whitespace-pre-wrap break-words font-semibold">{e.question}</span>
                          <span className={`badge ${e.status === "terbuka" ? "badge-masalah" : "badge-selesai"}`}>{e.status === "terbuka" ? "Terbuka" : "Diputus"}</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Diminta: {memberName(e.requestedBy, members)} · Untuk: {memberName(e.assigneeId, members)}
                        </div>
                        {e.decision ? <p className="whitespace-pre-wrap break-words text-xs">Keputusan: {e.decision}</p> : null}
                        {e.status === "terbuka" ? (
                          canDecide ? (
                            <QuickForm
                              prefix={`esc-${e.id}`}
                              submitLabel="Simpan keputusan"
                              onDone={() => {
                                reload();
                                onSaved();
                              }}
                              onSubmit={(vals) => api.decideEscalation(idea.id, e.id, { decision: vals.decision ?? "" })}
                              fields={[{ name: "decision", label: "Keputusan atasan", kind: "textarea", required: true }]}
                            />
                          ) : (
                            <p className="text-xs text-muted-foreground">Menunggu keputusan atasan.</p>
                          )
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </LoadView>
        {canEdit("escalationCreate", idea, actor) ? (
          <QuickForm
            prefix="esc-baru"
            submitLabel="Ajukan eskalasi"
            reset={true}
            onDone={() => {
              reload();
              onSaved();
            }}
            onSubmit={async (vals) => {
              const res = await api.createEscalation(idea.id, { question: vals.question ?? "" });
              if (res.status === "illegal_transition") {
                return {
                  status: "invalid",
                  issues: [{ path: "question", message: escalationStageMessage(idea.currentStage) }],
                } as const;
              }
              return res;
            }}
            fields={[{ name: "question", label: "Pertanyaan untuk atasan", kind: "textarea", required: true }]}
          />
        ) : (
          <p className="text-xs text-muted-foreground">Eskalasi diajukan oleh PM di tahap Pelaksanaan atau Pemantauan.</p>
        )}
      </div>
    </section>
  );
}

export function ClosingSection({ idea, actor, members, onSaved }: { idea: IdeaDetail; actor: Actor; members: Member[]; onSaved: () => void }) {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.closing(idea.id), `closing-${idea.id}-${idea.currentStage}`);
  const editable = canEdit("closing", idea, actor);
  const canSign = canEdit("signOff", idea, actor);
  const submitter = useSubmit();

  return (
    <section className="ocard" aria-labelledby="closing-heading">
      <h2 id="closing-heading" className="text-sm font-bold">
        Penutupan
      </h2>
      <div className="mt-3 flex flex-col gap-4">
        <LoadView state={state} reload={reload}>
          {(data) => {
            const c = data.closing;
            const checklist = [
              { label: "Berita acara serah terima", val: c.handoverNotes },
              { label: "Hasil uji akhir", val: c.finalTestResult },
              { label: "Target vs nyata", val: c.targetVsActual },
              { label: "Pelajaran", val: c.lessons },
              { label: "Rencana pendampingan", val: c.mentoringPlan },
              { label: "PIC pendampingan", val: c.mentoringPicId },
            ];

            return (
              <div className="flex flex-col gap-4">
                <ul className="flex flex-col gap-1 text-sm">
                  {checklist.map((item) => {
                    const ok = !!item.val;
                    return (
                      <li key={item.label} className="flex items-center gap-2">
                        <span aria-label={ok ? "sudah" : "belum"} className={ok ? "text-link font-bold" : "text-danger"}>
                          {ok ? "✓" : "✗"}
                        </span>
                        <span>{item.label}</span>
                      </li>
                    );
                  })}
                </ul>

                {editable && !c.signedOffBy ? (
                  <QuickForm
                    prefix="closing-form"
                    reset={false}
                    submitLabel="Simpan penutupan"
                    onDone={() => {
                      reload();
                      onSaved();
                    }}
                    onSubmit={(vals) =>
                      api.saveClosing(idea.id, {
                        handoverNotes: vals.handoverNotes ?? "",
                        finalTestResult: vals.finalTestResult ?? "",
                        targetVsActual: vals.targetVsActual ?? "",
                        lessons: vals.lessons ?? "",
                        mentoringPlan: vals.mentoringPlan ?? "",
                        mentoringPicId: vals.mentoringPicId || null,
                      })
                    }
                    fields={[
                      { name: "handoverNotes", label: "Berita acara serah terima", kind: "textarea", initial: c.handoverNotes ?? "" },
                      { name: "finalTestResult", label: "Hasil uji akhir", kind: "textarea", initial: c.finalTestResult ?? "" },
                      { name: "targetVsActual", label: "Target vs nyata", kind: "textarea", initial: c.targetVsActual ?? "" },
                      { name: "lessons", label: "Pelajaran", kind: "textarea", initial: c.lessons ?? "" },
                      { name: "mentoringPlan", label: "Rencana pendampingan", kind: "textarea", initial: c.mentoringPlan ?? "" },
                      {
                        name: "mentoringPicId",
                        label: "PIC pendampingan",
                        kind: "select",
                        options: [{ value: "", label: "Pilih orang" }, ...members.map((m) => ({ value: m.userId, label: m.displayName }))],
                        initial: c.mentoringPicId ?? (c.preparedBy ? "" : (idea.pmId ?? "")),
                      },
                    ]}
                  />
                ) : (
                  <ReadList
                    items={[
                      ["Berita acara serah terima", c.handoverNotes],
                      ["Hasil uji akhir", c.finalTestResult],
                      ["Target vs nyata", c.targetVsActual],
                      ["Pelajaran", c.lessons],
                      ["Rencana pendampingan", c.mentoringPlan],
                      ["PIC pendampingan", memberName(c.mentoringPicId, members)],
                    ]}
                  />
                )}

                <div className="border-t border-border pt-3 text-sm">
                  <div>Disusun oleh: {memberName(c.preparedBy, members)}</div>
                  <div>{c.signedOffBy ? `Ditandatangani oleh ${memberName(c.signedOffBy, members)} pada ${formatWibTime(c.signedOffAt)}` : "Belum ditandatangani atasan."}</div>
                </div>

                {canSign && !c.signedOffBy && !c.preparedBy ? (
                  <p className="text-xs text-muted-foreground">Tanda tangan bisa dilakukan setelah PM mengisi dan menyimpan penutupan.</p>
                ) : null}
                {canSign && !c.signedOffBy && c.preparedBy ? (
                  <div className="flex flex-col gap-2">
                    <FormError message={submitter.error} />
                    <button
                      type="button"
                      className="btn-yellow btn-block"
                      disabled={submitter.busy}
                      onClick={() =>
                        submitter.run(
                          () => api.signOff(idea.id),
                          () => {
                            reload();
                            onSaved();
                          },
                        )
                      }
                    >
                      {submitter.busy ? "Menandatangani..." : "Tandatangani penutupan"}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          }}
        </LoadView>
      </div>
    </section>
  );
}
