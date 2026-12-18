"use client";

import { useState, type FormEvent } from "react";
import { Section, Field, FormError, SubmitButton, TEXTAREA, CharCount, RagBadge, formatRp, formatDate, formatDateTime } from "@/components/ui";
import { DAILY_UPDATES, WEEKLY_SUMMARY, LIMITS } from "@/lib/rd/config";
import { memberName, can, addUpdate, addWeekly, setRag, addEscalation, answerEscalation, addScopeChange, decideScopeChange, RAG_LABELS } from "@/lib/rd/domain";
import { mutate, useActor } from "@/lib/rd/store";
import type { Db, Project, Rag, ScopeChange } from "@/lib/rd/types";

function currentMondayStr(now: Date): string {
  const d = new Date(now);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function DailyUpdatesSection({ db, project }: { db: Db; project: Project; now: Date }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldError(null);
    const res = mutate((d, act, n) => addUpdate(d, act, project.id, body, n));
    if (!res.ok) {
      setError(res.error);
      if (res.field) setFieldError(res.error);
      return;
    }
    setBody("");
  };

  const displayedUpdates = showAll ? project.updates : project.updates.slice(0, 5);

  return (
    <Section title="Update harian" id="sec-updates">
      <form onSubmit={handleSubmit} noValidate className="mt-3 flex flex-col gap-3">
        <FormError message={error} />
        <Field label="Update hari ini" id="body" hint="Apa yang dikerjakan hari ini, kendala, dan rencana besok." error={fieldError}>
          <textarea id="body" className={TEXTAREA} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Tulis update..." aria-invalid={!!fieldError} />
        </Field>
        <CharCount value={body} max={LIMITS.update} />
        <div className="flex justify-end">
          <SubmitButton label="Kirim update" block={false} />
        </div>
      </form>

      <div className="mt-4 border-t border-border pt-3">
        {project.updates.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada update harian. Update pertama akan muncul juga di linimasa dasbor.</p>
        ) : (
          <ul className="flex flex-col">
            {displayedUpdates.map((u) => (
              <li key={u.id} className="border-b border-border py-2 last:border-0">
                <p className="text-xs text-muted-foreground">
                  {memberName(db, u.authorId)} · {formatDateTime(u.at)}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm">{u.body}</p>
              </li>
            ))}
          </ul>
        )}
        {project.updates.length > 5 && !showAll ? (
          <button type="button" className="link mt-2 text-xs" onClick={() => setShowAll(true)}>
            Tampilkan semua ({project.updates.length})
          </button>
        ) : null}
      </div>
    </Section>
  );
}

function WeeklySummarySection({ db, project, now }: { db: Db; project: Project; now: Date }) {
  const actor = useActor();
  const isPm = can(actor, ["pm"]);
  const [weekStart, setWeekStart] = useState(currentMondayStr(now));
  const [rag, setRagState] = useState<Rag>(project.rag ?? "hijau");
  const [summary, setSummary] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = mutate((d, act, n) => addWeekly(d, act, project.id, weekStart, summary, rag, n));
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSummary("");
  };

  return (
    <Section title="Ringkasan mingguan" id="sec-weekly">
      {isPm ? (
        <form onSubmit={handleSubmit} noValidate className="mt-3 flex flex-col gap-3">
          <FormError message={error} />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Minggu mulai (Senin)" id="weekStart">
              <input type="date" id="weekStart" className="field-input" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
            </Field>
            <Field label="RAG" id="rag">
              <select id="rag" className="field-input" value={rag} onChange={(e) => setRagState(e.target.value as Rag)}>
                {(Object.keys(RAG_LABELS) as Rag[]).map((r) => (
                  <option key={r} value={r}>
                    {RAG_LABELS[r]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Ringkasan" id="summary">
            <textarea id="summary" className={TEXTAREA} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Ringkasan mingguan..." />
          </Field>
          <div className="flex justify-end">
            <button type="submit" className="chip">
              Simpan ringkasan
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Ringkasan mingguan diisi PM.</p>
      )}

      <div className="mt-4 border-t border-border pt-3">
        {project.weekly.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada ringkasan mingguan.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {project.weekly.map((w) => (
              <li key={w.id} className="border-b border-border pb-3 last:border-0">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Minggu {formatDate(w.weekStart)}</span>
                  <RagBadge rag={w.rag} />
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm">{w.summary}</p>
                <p className="mt-1 text-xs text-muted-foreground">Oleh {memberName(db, w.authorId)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}

function RagSection({ project }: { project: Project }) {
  const actor = useActor();
  const isPm = can(actor, ["pm"]);
  const [error, setError] = useState<string | null>(null);

  const handleRagChange = (r: Rag) => {
    setError(null);
    const res = mutate((d, act, n) => setRag(d, act, project.id, r, n));
    if (!res.ok) setError(res.error);
  };

  return (
    <Section title="Kondisi (RAG)" id="sec-rag">
      <FormError message={error} />
      <div className="mt-3 flex items-center gap-3">
        <RagBadge rag={project.rag} />
        {!project.rag ? <span className="text-xs text-muted-foreground">Belum diisi</span> : null}
      </div>
      {isPm && project.stage === "pengerjaan" ? (
        <div className="chip-row mt-3">
          {(["hijau", "kuning", "merah"] as Rag[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={project.rag === r}
              className={`chip ${project.rag === r ? "bg-primary text-primary-foreground font-bold" : ""}`}
              onClick={() => handleRagChange(r)}
            >
              {RAG_LABELS[r]}
            </button>
          ))}
        </div>
      ) : null}
    </Section>
  );
}

function EscalationsSection({ db, project }: { db: Db; project: Project }) {
  const actor = useActor();
  const isPm = can(actor, ["pm"]);
  const isAtasan = can(actor, ["atasan"]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [answerInputs, setAnswerInputs] = useState<Record<string, string>>({});

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = mutate((d, act, n) => addEscalation(d, act, project.id, question, n));
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setQuestion("");
  };

  const handleAnswer = (escId: string) => {
    const ans = answerInputs[escId] ?? "";
    const res = mutate((d, act, n) => answerEscalation(d, act, project.id, escId, ans, n));
    if (!res.ok) {
      setError(res.error);
    }
  };

  return (
    <Section title="Eskalasi" id="sec-escalations">
      <FormError message={error} />
      <div className="mt-3">
        {project.escalations.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada eskalasi.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {project.escalations.map((e) => (
              <li key={e.id} className="ocard bg-muted p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm font-bold">{e.question}</p>
                  {e.status === "terbuka" ? <span className="badge badge-proses">Terbuka</span> : <span className="badge badge-selesai">Dijawab</span>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Oleh {memberName(db, e.askedById)} · {formatDateTime(e.at)}
                </p>

                {e.status === "dijawab" ? (
                  <div className="mt-2 rounded bg-card p-2 text-xs">
                    <p className="font-bold">Jawaban oleh {memberName(db, e.answeredById)}:</p>
                    <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{e.answer}</p>
                  </div>
                ) : isAtasan ? (
                  <div className="mt-3 flex flex-col gap-2">
                    <Field label="Jawaban atasan" id={`answer-${e.id}`}>
                      <textarea
                        id={`answer-${e.id}`}
                        className={TEXTAREA}
                        value={answerInputs[e.id] ?? ""}
                        onChange={(ev) => setAnswerInputs({ ...answerInputs, [e.id]: ev.target.value })}
                        placeholder="Tulis jawaban..."
                      />
                    </Field>
                    <div className="flex justify-end">
                      <button type="button" className="chip" onClick={() => handleAnswer(e.id)}>
                        Kirim jawaban
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">Menunggu jawaban atasan.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {isPm && project.stage === "pengerjaan" ? (
        <form onSubmit={handleAdd} noValidate className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
          <Field label="Pertanyaan eskalasi" id="question">
            <textarea id="question" className={TEXTAREA} value={question} onChange={(ev) => setQuestion(ev.target.value)} placeholder="Tulis eskalasi..." />
          </Field>
          <div className="flex justify-end">
            <button type="submit" className="chip">
              Ajukan eskalasi
            </button>
          </div>
        </form>
      ) : null}
    </Section>
  );
}

function ScopeChangesSection({ db, project }: { db: Db; project: Project }) {
  const actor = useActor();
  const isPm = can(actor, ["pm"]);
  const isAtasan = can(actor, ["atasan"]);
  const [description, setDescription] = useState("");
  const [costImpact, setCostImpact] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = mutate((d, act, n) => addScopeChange(d, act, project.id, description, costImpact, n));
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDescription("");
    setCostImpact("");
  };

  const handleDecide = (scId: string, approve: boolean) => {
    setError(null);
    const res = mutate((d, act, n) => decideScopeChange(d, act, project.id, scId, approve, n));
    if (!res.ok) setError(res.error);
  };

  return (
    <Section title="Ubah lingkup" id="sec-scope">
      <FormError message={error} />
      <div className="mt-3">
        {project.scopeChanges.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada perubahan lingkup.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {project.scopeChanges.map((sc: ScopeChange) => (
              <li key={sc.id} className="ocard bg-muted p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm">{sc.description}</p>
                  {sc.status === "diajukan" ? <span className="badge badge-proses">Diajukan</span> : sc.status === "disetujui" ? <span className="badge badge-selesai">Disetujui</span> : <span className="badge badge-masalah">Ditolak</span>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Dampak biaya {formatRp(sc.costImpactRp)} · Oleh {memberName(db, sc.requestedById)}
                </p>

                {sc.status === "diajukan" ? (
                  isAtasan ? (
                    <div className="mt-3 flex gap-2">
                      <button type="button" className="chip" onClick={() => handleDecide(sc.id, true)}>
                        Setujui
                      </button>
                      <button type="button" className="chip text-danger" onClick={() => handleDecide(sc.id, false)}>
                        Tolak
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">Menunggu keputusan atasan.</p>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {isPm && project.stage === "pengerjaan" ? (
        <form onSubmit={handleAdd} noValidate className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
          <Field label="Perubahan lingkup" id="description">
            <textarea id="description" className={TEXTAREA} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Deskripsi perubahan..." />
          </Field>
          <Field label="Dampak biaya (Rp)" id="costImpact" hint="Boleh minus bila menghemat.">
            <input type="text" id="costImpact" className="field-input" value={costImpact} onChange={(e) => setCostImpact(e.target.value)} inputMode="numeric" placeholder="-2.000.000 atau 5.000.000" />
          </Field>
          <div className="flex justify-end">
            <button type="submit" className="chip">
              Ajukan perubahan
            </button>
          </div>
        </form>
      ) : null}
    </Section>
  );
}

export function ProjectActivity({ db, project }: { db: Db; project: Project }) {
  const now = new Date();

  return (
    <div className="flex flex-col gap-4">
      {DAILY_UPDATES ? <DailyUpdatesSection db={db} project={project} now={now} /> : null}
      {WEEKLY_SUMMARY ? <WeeklySummarySection db={db} project={project} now={now} /> : null}
      <RagSection project={project} />
      <EscalationsSection db={db} project={project} />
      <ScopeChangesSection db={db} project={project} />
    </div>
  );
}
