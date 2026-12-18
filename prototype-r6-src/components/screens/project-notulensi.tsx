"use client";

/** Notulensi tab. Drafted with Gemini (ai.py, job redigma-bdpm-tracker-rev1), fixed by hand. */
import { useState, type FormEvent } from "react";
import { Section, Field, FormError, SubmitButton, TEXTAREA, CharCount, formatDate, formatDateTime } from "@/components/ui";
import { addNotulensi, memberName, can, todayStr } from "@/lib/rd/domain";
import { mutate, useActor } from "@/lib/rd/store";
import { LIMITS } from "@/lib/rd/config";
import type { Db, Project } from "@/lib/rd/types";

export function ProjectNotulensi({ db, project }: { db: Db; project: Project }) {
  const actor = useActor();
  const [date, setDate] = useState(todayStr(new Date()));
  const [participants, setParticipants] = useState("");
  const [summary, setSummary] = useState("");
  const [decisions, setDecisions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canAdd = can(actor, ["bd", "pm", "atasan"]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canAdd) return;
    setError(null);
    setFieldError(null);
    setSuccess(false);
    setIsSubmitting(true);

    const res = mutate((currentDb, currentActor, currentDate) => 
      addNotulensi(currentDb, currentActor, project.id, {
        date,
        participants,
        summary,
        decisions,
      }, currentDate)
    );

    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      if (res.field) setFieldError(res.field);
      return;
    }

    setSuccess(true);
    setParticipants("");
    setSummary("");
    setDecisions("");
    setDate(todayStr(new Date()));
  };

  const sortedNotulensi = [...(project.notulensi || [])].sort((a, b) => {
    return b.date.localeCompare(a.date) || b.at.localeCompare(a.at);
  });

  return (
    <div className="min-w-0">
      <Section title={`Notulensi (${sortedNotulensi.length})`} id="notulensi">
        {canAdd ? (
          <form onSubmit={handleSubmit} noValidate className="mt-3 flex min-w-0 flex-col gap-4 border-b border-border pb-5">
            <h3 className="font-semibold text-sm">Tambah notulensi</h3>
            
            {error && !fieldError && <FormError message={error} />}
            {success && (
              <div role="status" className="text-sm font-semibold text-primary">
                Notulensi tersimpan.
              </div>
            )}

            <Field label="Tanggal" id="notulensi-date" error={fieldError === "date" ? error : null}>
              <input
                id="notulensi-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="field-input"
              />
            </Field>

            <Field label="Peserta" id="notulensi-participants" error={fieldError === "participants" ? error : null} hint="Pisahkan dengan koma atau baris baru">
              <input
                id="notulensi-participants"
                type="text"
                value={participants}
                onChange={(e) => setParticipants(e.target.value)}
                className="field-input"
                placeholder="Misal: Dina, Raka, Wulan"
              />
            </Field>

            <Field label="Ringkasan" id="notulensi-summary" error={fieldError === "summary" ? error : null}>
              <textarea
                id="notulensi-summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className={TEXTAREA}
              />
              <CharCount value={summary} max={LIMITS.longText} />
            </Field>

            <Field label="Keputusan / output diskusi" id="notulensi-decisions" error={fieldError === "decisions" ? error : null}>
              <textarea
                id="notulensi-decisions"
                value={decisions}
                onChange={(e) => setDecisions(e.target.value)}
                className={TEXTAREA}
              />
              <CharCount value={decisions} max={LIMITS.longText} />
            </Field>

            <SubmitButton label="Simpan notulensi" disabled={isSubmitting} />
          </form>
        ) : (
          <div className="mt-3 text-sm text-muted-foreground min-w-0">
            Hanya BD, PM, atau atasan yang bisa menambah notulensi.
          </div>
        )}

        <div className="mt-4 flex min-w-0 flex-col gap-3">
          {sortedNotulensi.length === 0 ? (
            <div className="text-sm text-muted-foreground py-4 text-center">
              Belum ada notulensi rapat untuk proyek ini.
            </div>
          ) : (
            sortedNotulensi.map((note) => (
              <div key={note.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 min-w-0">
                  <span className="font-medium text-sm">{formatDate(note.date)}</span>
                  <span className="min-w-0 text-xs text-muted-foreground break-words [overflow-wrap:anywhere]">Peserta: {note.participants}</span>
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Ringkasan</div>
                  <div className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere] min-w-0">
                    {note.summary}
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Keputusan / output diskusi</div>
                  <div className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere] min-w-0">
                    {note.decisions}
                  </div>
                </div>

                <div className="text-xs text-muted-foreground pt-2 border-t border-border min-w-0">
                  Dicatat oleh {memberName(db, note.byId)} · {formatDateTime(note.at)}
                </div>
              </div>
            ))
          )}
        </div>
      </Section>
    </div>
  );
}