"use client";

import { useState } from "react";
import { Field, FormError, CharCount, TEXTAREA, Section, formatDate, formatDateTime } from "@/components/ui";
import {
  addDays,
  addDeliverable,
  addPhase,
  can,
  markDeliverable,
  memberName,
  phaseStates,
  removeDeliverable,
  removePhase,
  unmarkDeliverable,
  updatePhase,
} from "@/lib/rd/domain";
import { LIMITS } from "@/lib/rd/config";
import { mutate, useActor } from "@/lib/rd/store";
import type { Db, Deliverable, Phase, Project } from "@/lib/rd/types";

type Mode = "rencana" | "kerja" | "baca";
type PhaseState = "selesai" | "aktif" | "terkunci";

function LockIcon() {
  return (
    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function StateBadge({ state }: { state: PhaseState }) {
  if (state === "selesai") return <span className="badge badge-selesai">Selesai</span>;
  if (state === "aktif") return <span className="badge badge-proses">Aktif</span>;
  return (
    <span className="badge gap-1 border border-border text-muted-foreground">
      <LockIcon /> Terkunci
    </span>
  );
}

/** PRD phase stepper. A phase opens only when every hasil wajib (with catatan hasil) of the phases before it is met. */
export function PhaseStepper({ db, project, mode }: { db: Db; project: Project; mode: Mode }) {
  const actor = useActor();
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const states = phaseStates(project);
  const canEdit = mode !== "baca" && can(actor, ["pm"]);
  const activeIdx = states.indexOf("aktif");
  const fallback = project.phases[activeIdx >= 0 ? activeIdx : project.phases.length - 1]?.id ?? null;
  const selectedId = picked && project.phases.some((p) => p.id === picked) ? picked : fallback;
  const selIdx = project.phases.findIndex((p) => p.id === selectedId);
  const selected = selIdx >= 0 ? project.phases[selIdx] : undefined;
  const selState: PhaseState = states[selIdx] ?? "terkunci";

  return (
    <Section
      title="Phase pengerjaan"
      id="phase-pengerjaan"
      actions={
        canEdit ? (
          <button type="button" className="chip" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            {editing ? "Selesai mengubah" : "Ubah rencana phase"}
          </button>
        ) : null
      }
    >
      {project.phases.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada phase. Template dipasang saat PM memulai pelaksanaan.</p>
      ) : (
        <ol className="flex flex-col gap-2 md:flex-row" aria-label="Urutan phase">
          {project.phases.map((ph, i) => {
            const st = states[i] ?? "terkunci";
            const done = ph.deliverables.filter((d) => d.done).length;
            const isSel = ph.id === selectedId;
            return (
              <li key={ph.id} className="min-w-0 md:flex-1">
                <button
                  type="button"
                  aria-pressed={isSel}
                  aria-current={st === "aktif" && mode === "kerja" ? "step" : undefined}
                  onClick={() => setPicked(ph.id)}
                  className={`flex w-full flex-col gap-1 rounded-2xl border bg-card p-3 text-left ${isSel ? "border-primary ring-2 ring-primary/30" : "border-border"} ${st === "terkunci" ? "opacity-80" : ""}`}
                >
                  <span className="text-xs text-muted-foreground">Phase {i + 1}</span>
                  <span className="font-bold break-words [overflow-wrap:anywhere]">{ph.title}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <StateBadge state={st} />
                    <span className="text-xs">
                      {done}/{ph.deliverables.length} hasil wajib
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">Target {formatDate(ph.targetDate)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {selected ? (
        <div className="mt-2 flex min-w-0 flex-col gap-3 border-t border-border pt-3">
          {editing ? <PhaseEditForm key={selected.id} project={project} phase={selected} onRemoved={() => setPicked(null)} /> : null}
          <h3 className="font-bold break-words">Hasil wajib — {selected.title}</h3>
          {mode === "rencana" ? <p className="text-sm text-muted-foreground">Hasil wajib bisa ditandai setelah pengerjaan dimulai.</p> : null}
          {mode === "kerja" && selState === "terkunci" ? (
            <p className="alert-error" role="note">
              Phase ini terkunci. Penuhi dulu semua hasil wajib dan catatan hasil di phase sebelumnya.
            </p>
          ) : null}
          {selected.deliverables.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada hasil wajib di phase ini.</p> : null}
          <ul className="flex flex-col gap-2">
            {selected.deliverables.map((d) => (
              <DeliverableItem key={d.id} db={db} project={project} phase={selected} d={d} mode={mode} locked={selState === "terkunci"} editing={editing} />
            ))}
          </ul>
          {editing ? <AddDeliverableForm project={project} phase={selected} /> : null}
        </div>
      ) : null}

      {editing ? <AddPhaseForm project={project} /> : null}
    </Section>
  );
}

function DeliverableItem({ db, project, phase, d, mode, locked, editing }: { db: Db; project: Project; phase: Phase; d: Deliverable; mode: Mode; locked: boolean; editing: boolean }) {
  const actor = useActor();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const canMark = mode === "kerja" && !locked && can(actor, ["pm", "anggota"]);
  const canUnmark = mode === "kerja" && can(actor, ["pm"]);
  const noteId = `note-${d.id}`;

  const run = (fn: Parameters<typeof mutate>[0], after?: () => void) => {
    setError(null);
    const res = mutate(fn);
    if (!res.ok) setError(res.error);
    else after?.();
  };

  return (
    <li className={`flex min-w-0 flex-col gap-2 rounded-xl border border-border p-3 ${locked && !d.done ? "opacity-60" : ""}`}>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <p className={`min-w-0 flex-1 break-words [overflow-wrap:anywhere] ${d.done ? "font-semibold" : ""}`}>
          {d.done ? <span className="text-primary">✓ </span> : locked ? <LockIcon /> : null} {d.title}
        </p>
        <div className="flex flex-wrap gap-2">
          {!d.done && canMark && !open ? (
            <button type="button" className="chip" onClick={() => setOpen(true)}>
              Tandai terpenuhi
            </button>
          ) : null}
          {d.done && canUnmark ? (
            <button type="button" className="link" onClick={() => run((db2, a, now) => unmarkDeliverable(db2, a, project.id, phase.id, d.id, now))}>
              Batal tandai
            </button>
          ) : null}
          {editing && !d.done ? (
            <button type="button" className="link text-danger" onClick={() => run((db2, a, now) => removeDeliverable(db2, a, project.id, phase.id, d.id, now))}>
              Hapus
            </button>
          ) : null}
        </div>
      </div>
      {d.done ? (
        <>
          <p className="text-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{d.note}</p>
          <p className="text-xs text-muted-foreground">
            {memberName(db, d.doneBy)}
            {d.doneAt ? ` · ${formatDateTime(d.doneAt)}` : ""}
          </p>
        </>
      ) : null}
      {open && !d.done ? (
        <form
          noValidate
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run((db2, a, now) => markDeliverable(db2, a, project.id, phase.id, d.id, note, now), () => {
              setOpen(false);
              setNote("");
            });
          }}
        >
          <Field label="Catatan hasil" id={noteId} hint="Wajib. Tulis bukti atau tautan hasilnya." error={error}>
            <textarea id={noteId} className={TEXTAREA} value={note} aria-invalid={error ? true : undefined} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <CharCount value={note} max={LIMITS.note} />
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-yellow">
              Simpan
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              Batal
            </button>
          </div>
        </form>
      ) : error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

function PhaseEditForm({ project, phase, onRemoved }: { project: Project; phase: Phase; onRemoved: () => void }) {
  const [title, setTitle] = useState(phase.title);
  const [date, setDate] = useState(phase.targetDate);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);
  const tId = `phase-title-${phase.id}`;
  const dId = `phase-date-${phase.id}`;

  return (
    <form
      noValidate
      className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        setField(null);
        const res = mutate((db, a, now) => updatePhase(db, a, project.id, phase.id, title, date, now));
        if (!res.ok) {
          setError(res.error);
          setField(res.field ?? null);
        }
      }}
    >
      <div className="grid gap-2 md:grid-cols-[1fr_200px]">
        <Field label="Nama phase" id={tId} error={field === "title" ? error : null}>
          <input id={tId} className="field-input" value={title} aria-invalid={field === "title" ? true : undefined} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Target" id={dId} error={field === "targetDate" ? error : null}>
          <input id={dId} type="date" className="field-input" value={date} aria-invalid={field === "targetDate" ? true : undefined} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      {error && !field ? <FormError message={error} /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="chip">
          Simpan phase
        </button>
        <button
          type="button"
          className="link text-danger"
          onClick={() => {
            if (!window.confirm("Hapus phase ini?")) return;
            setError(null);
            setField(null);
            const res = mutate((db, a, now) => removePhase(db, a, project.id, phase.id, now));
            if (!res.ok) setError(res.error);
            else onRemoved();
          }}
        >
          Hapus phase
        </button>
      </div>
    </form>
  );
}

function AddDeliverableForm({ project, phase }: { project: Project; phase: Phase }) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = `new-deliv-${phase.id}`;
  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        const res = mutate((db, a, now) => addDeliverable(db, a, project.id, phase.id, title, now));
        if (!res.ok) setError(res.error);
        else setTitle("");
      }}
    >
      <Field label="Tambah hasil wajib" id={id} error={error}>
        <div className="flex gap-2">
          <input id={id} className="field-input" value={title} placeholder="Contoh: Dokumen uji coba" aria-invalid={error ? true : undefined} onChange={(e) => setTitle(e.target.value)} />
          <button type="submit" className="chip h-[52px]">
            Tambah
          </button>
        </div>
      </Field>
    </form>
  );
}

function AddPhaseForm({ project }: { project: Project }) {
  const last = project.phases[project.phases.length - 1];
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(last ? addDays(last.targetDate, 14) : project.targetDate);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="mt-2 flex flex-col gap-2 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        setField(null);
        const res = mutate((db, a, now) => addPhase(db, a, project.id, title, date, now));
        if (!res.ok) {
          setError(res.error);
          setField(res.field ?? null);
        } else setTitle("");
      }}
    >
      <h3 className="font-bold">Tambah phase</h3>
      <div className="grid gap-2 md:grid-cols-[1fr_200px]">
        <Field label="Nama phase" id="new-phase-title" error={field === "title" ? error : null}>
          <input id="new-phase-title" className="field-input" value={title} placeholder="Contoh: Peluncuran" aria-invalid={field === "title" ? true : undefined} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Target" id="new-phase-date" error={field === "targetDate" ? error : null}>
          <input id="new-phase-date" type="date" className="field-input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      {error && field !== "title" && field !== "targetDate" ? <FormError message={error} /> : null}
      <div>
        <button type="submit" className="chip">
          Tambah phase
        </button>
      </div>
    </form>
  );
}
