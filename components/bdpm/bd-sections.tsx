"use client";

import { getBdpmApi } from "@/lib/bdpm/source";
import { canEdit } from "@/lib/bdpm/permissions";
import { formatRp, todayWib } from "@/lib/bdpm/messages";
import type { Actor, IdeaDetail, Member } from "@/lib/bdpm/types";
import { QuickForm, ReadList } from "./quick-form";
import { memberName, parseRp } from "./common";

export function InterviewSection({ idea, actor, members, onSaved }: { idea: IdeaDetail; actor: Actor; members: Member[]; onSaved: () => void }) {
  const api = getBdpmApi();
  const editable = canEdit("interview", idea, actor);

  return (
    <section className="ocard" aria-labelledby="interview-heading">
      <h2 id="interview-heading" className="text-sm font-bold">
        Wawancara (T1)
      </h2>
      <div className="mt-3 flex flex-col gap-3">
        {idea.interviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada catatan wawancara.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {idea.interviews.map((item) => (
              <div key={item.id} className="flex flex-col gap-1 border-b border-border pb-2 text-sm">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{item.heldOn}</span>
                  <span>{memberName(item.interviewerId, members)}</span>
                </div>
                <p className="whitespace-pre-wrap break-words">{item.notes}</p>
              </div>
            ))}
          </div>
        )}
        {editable ? (
          <QuickForm
            prefix="wawancara"
            submitLabel="Simpan catatan"
            onDone={onSaved}
            onSubmit={(values) =>
              api.addInterview(idea.id, {
                heldOn: values.heldOn ?? todayWib(),
                notes: values.notes ?? "",
              })
            }
            fields={[
              { name: "heldOn", label: "Tanggal", kind: "date", required: true, initial: todayWib() },
              { name: "notes", label: "Catatan wawancara", kind: "textarea", required: true },
            ]}
          />
        ) : null}
      </div>
    </section>
  );
}

export function ScqaSection({ idea, actor, onSaved }: { idea: IdeaDetail; actor: Actor; members: Member[]; onSaved: () => void }) {
  const api = getBdpmApi();
  const editable = canEdit("scqa", idea, actor);

  return (
    <section className="ocard" aria-labelledby="scqa-heading">
      <h2 id="scqa-heading" className="text-sm font-bold">
        SCQA
      </h2>
      <div className="mt-3 flex flex-col gap-3">
        {editable ? (
          <QuickForm
            prefix="scqa"
            reset={false}
            submitLabel="Simpan SCQA"
            onDone={onSaved}
            onSubmit={(values) =>
              api.saveScqa(idea.id, {
                situation: values.situation,
                complication: values.complication,
                question: values.question,
                answer: values.answer,
              })
            }
            fields={[
              { name: "situation", label: "Situasi", required: true, initial: idea.scqa?.situation ?? "" },
              { name: "complication", label: "Komplikasi", required: true, initial: idea.scqa?.complication ?? "" },
              { name: "question", label: "Pertanyaan", required: true, initial: idea.scqa?.question ?? "" },
              { name: "answer", label: "Jawaban", kind: "textarea", required: true, initial: idea.scqa?.answer ?? "" },
            ]}
          />
        ) : (
          <>
            <ReadList
              items={[
                ["Situasi", idea.scqa?.situation],
                ["Komplikasi", idea.scqa?.complication],
                ["Pertanyaan", idea.scqa?.question],
                ["Jawaban", idea.scqa?.answer],
              ]}
            />
            {idea.status === "aktif" ? (
              <p className="text-xs text-muted-foreground">Hanya bisa diubah di tahap Validasi SCQA dan Keputusan.</p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

export function ProgramDocSection({ idea, actor, members, onSaved }: { idea: IdeaDetail; actor: Actor; members: Member[]; onSaved: () => void }) {
  const api = getBdpmApi();
  const editable = canEdit("programDoc", idea, actor);
  const doc = idea.programDoc;

  const pmOptions = [{ value: "", label: "Belum ditunjuk" }, ...members.filter((m) => m.roles.includes("pm")).map((m) => ({ value: m.userId, label: m.displayName }))];
  const canAssignPm = canEdit("assignPm", idea, actor);

  return (
    <section className="ocard" aria-labelledby="programdoc-heading">
      <h2 id="programdoc-heading" className="text-sm font-bold">
        Dokumen program
      </h2>
      <div className="mt-3 flex flex-col gap-4">
        {editable ? (
          <QuickForm
            prefix="progdoc"
            reset={false}
            submitLabel="Simpan dokumen program"
            onDone={onSaved}
            onSubmit={(values) =>
              api.saveProgramDoc(idea.id, {
                problem: values.problem || undefined,
                goal: values.goal || undefined,
                targetMetrics: values.targetMetrics || undefined,
                scopeIn: values.scopeIn || undefined,
                scopeOut: values.scopeOut || undefined,
                costEstimateRp: parseRp(values.costEstimateRp ?? "") ?? undefined,
                benefitEstimate: values.benefitEstimate || undefined,
                bigPlanFlow: values.bigPlanFlow || undefined,
                bigPlanMilestones: values.bigPlanMilestones || undefined,
                bigPlanBudgetRp: parseRp(values.bigPlanBudgetRp ?? "") ?? undefined,
              })
            }
            fields={[
              { name: "problem", label: "Masalah", kind: "textarea", initial: doc?.problem ?? "" },
              { name: "goal", label: "Tujuan", kind: "textarea", initial: doc?.goal ?? "" },
              { name: "targetMetrics", label: "Target angka", kind: "textarea", initial: doc?.targetMetrics ?? "" },
              { name: "scopeIn", label: "Lingkup masuk", kind: "textarea", initial: doc?.scopeIn ?? "" },
              { name: "scopeOut", label: "Lingkup keluar", kind: "textarea", initial: doc?.scopeOut ?? "" },
              { name: "costEstimateRp", label: "Perkiraan biaya (Rp)", kind: "rp", hint: "Angka rupiah, tanpa titik juga boleh", initial: doc?.costEstimateRp ? String(doc.costEstimateRp) : "" },
              { name: "benefitEstimate", label: "Perkiraan manfaat", kind: "textarea", initial: doc?.benefitEstimate ?? "" },
              { name: "bigPlanFlow", label: "Rencana besar: alur", kind: "textarea", initial: doc?.bigPlanFlow ?? "" },
              { name: "bigPlanMilestones", label: "Rencana besar: tenggat utama", kind: "textarea", initial: doc?.bigPlanMilestones ?? "" },
              { name: "bigPlanBudgetRp", label: "Rencana besar: anggaran (Rp)", kind: "rp", hint: "Angka rupiah, tanpa titik juga boleh", initial: doc?.bigPlanBudgetRp ? String(doc.bigPlanBudgetRp) : "" },
            ]}
          />
        ) : (
          <>
            <ReadList
              items={[
                ["Masalah", doc?.problem],
                ["Tujuan", doc?.goal],
                ["Target angka", doc?.targetMetrics],
                ["Lingkup masuk", doc?.scopeIn],
                ["Lingkup keluar", doc?.scopeOut],
                ["Perkiraan biaya (Rp)", formatRp(doc?.costEstimateRp)],
                ["Perkiraan manfaat", doc?.benefitEstimate],
                ["Rencana besar: alur", doc?.bigPlanFlow],
                ["Rencana besar: tenggat utama", doc?.bigPlanMilestones],
                ["Rencana besar: anggaran (Rp)", formatRp(doc?.bigPlanBudgetRp)],
              ]}
            />
            <p className="text-xs text-muted-foreground">Hanya bisa diubah di tahap Validasi SCQA sampai Dokumen Kejelasan.</p>
          </>
        )}

        <div className="border-t border-border pt-3">
          <h3 className="text-xs font-bold uppercase text-muted-foreground">PM ditunjuk</h3>
          {canAssignPm ? (
            <QuickForm
              prefix="pm-assign"
              reset={false}
              submitLabel="Simpan PM"
              onDone={onSaved}
              onSubmit={(values) => api.updateIdea(idea.id, { pmId: values.pmId || null })}
              fields={[{ name: "pmId", label: "Project Manager", kind: "select", options: pmOptions, initial: idea.pmId ?? "" }]}
            />
          ) : (
            <p className="mt-1 text-sm">PM: {memberName(idea.pmId, members)}</p>
          )}
        </div>
      </div>
    </section>
  );
}
