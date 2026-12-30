"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Field, FormError } from "@/components/bdpm/common";
import { ReadList } from "@/components/bdpm/quick-form";
import { useIdeaSave } from "@/components/bdpm/use-idea-save";
import { changedFields } from "@/lib/bdpm/safe-save";
import { formatTanggalId } from "@/lib/bdpm/tracker";
import { DECISION_KIND_LABELS, isStale } from "@/lib/bdpm/ops";
import {
  CLARITY_QUESTIONS,
  FUTURE_UPDATE,
  HANDOVER_LABELS,
  addStep,
  changeHold,
  clarityMissing,
  formatRupiah,
  githubCommitsUrl,
  handoverStatus,
  lastDoneIndex,
  lastUpdateOn,
  monitoringDays,
  moveStep,
  normalizeWorkplan,
  removeStep,
  sortedUpdates,
  stepState,
  todayWib,
  toggleStep,
  workflowProgress,
  newEntryId,
  updateExtras,
} from "@/lib/bdpm/workplan";
import type { IdeaDetail, ProjectWorkplan, Stage, WorkplanPerson, WorkplanStep } from "@/lib/bdpm/types";

/**
 * Rencana kerja proyek sesuai meeting Corporate Development 17 Des 2026:
 * kejelasan ide → satu objektif & tim → alur kerja berurutan → update progres
 * → keputusan hold → serah terima ke user / Data IT.
 * Disimpan lewat useIdeaSave: perubahan ditempel ke data terbaru supaya tulisan orang lain tidak hilang.
 */

const HANDOVER_STAGES: readonly Stage[] = ["pemantauan", "penutupan", "selesai"];

/** Divisi terlibat = divisi lama + divisi dari daftar orang (tanpa duplikat, tanpa beda huruf besar/kecil). */
function mergeDivisions(existing: string[], added: string[]): string[] {
  const out: string[] = [];
  for (const d of [...existing, ...added]) {
    if (!out.some((x) => x.toLowerCase() === d.toLowerCase())) out.push(d);
  }
  return out;
}

interface SectionProps {
  idea: IdeaDetail;
  wp: ProjectWorkplan;
  canEdit: boolean;
  onSaved: () => void;
}

function Card({ id, title, badge, children }: { id: string; title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <section className="ocard flex min-w-0 flex-col gap-3" aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-bold">{title}</h2>
        {badge}
      </div>
      {children}
    </section>
  );
}

function EditButtons({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button type="submit" className="btn-yellow" disabled={busy}>{busy ? "Menyimpan..." : "Simpan"}</button>
      <button type="button" className="chip" onClick={onCancel} disabled={busy}>Batal</button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Kejelasan ide (wawancara kelayakan)
// ---------------------------------------------------------------------------

const clarityForm = (wp: ProjectWorkplan) => ({ ideaSource: wp.ideaSource, ideaReceivedBy: wp.ideaReceivedBy, ...wp.clarity });

function ClaritySection({ idea, wp, canEdit, onSaved }: SectionProps) {
  const { busy, error, save, clearError } = useIdeaSave(idea.id, onSaved);
  const [editing, setEditing] = useState(false);
  const [opened, setOpened] = useState(() => clarityForm(wp));
  const [form, setForm] = useState(opened);
  const missing = clarityMissing(wp.clarity);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const edited = { ...form, ideaSource: form.ideaSource.trim(), ideaReceivedBy: form.ideaReceivedBy.trim() };
    const ok = await save((fresh) => {
      const now = clarityForm(fresh);
      const changed = changedFields(opened, edited, now);
      if (!changed) return null;
      const { ideaSource, ideaReceivedBy, ...clarity } = { ...now, ...changed };
      return { workplan: { ...fresh, ideaSource, ideaReceivedBy, clarity } };
    });
    if (ok) setEditing(false);
  }

  function open() {
    const now = clarityForm(wp);
    setOpened(now);
    setForm(now);
    clearError();
    setEditing(true);
  }

  return (
    <Card
      id="wp-clarity"
      title="Kejelasan ide"
      badge={
        missing.length === 0 ? (
          <span className="badge badge-selesai">Lengkap</span>
        ) : (
          <span className="badge badge-proses">{missing.length} pertanyaan belum dijawab</span>
        )
      }
    >
      <p className="text-xs text-muted-foreground">
        Wajib diwawancarai sebelum ide dilanjutkan: ide sering muncul dari obrolan informal, jadi pastikan jelas dulu.
      </p>
      {!editing ? (
        <>
          <ReadList
            items={[
              ["Sumber ide (siapa / dari mana)", wp.ideaSource || null],
              ["Penerima ide di tim", wp.ideaReceivedBy || null],
              ...CLARITY_QUESTIONS.map((q): [string, string | null] => [q.label, wp.clarity[q.key] || null]),
            ]}
          />
          {canEdit ? (
            <div>
              <button type="button" className="chip" onClick={open}>Isi / ubah kejelasan</button>
            </div>
          ) : null}
        </>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormError message={error} />
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <Field label="Sumber ide (siapa / dari mana)" id="wp-source-idea">
              <input id="wp-source-idea" className="field-input" value={form.ideaSource}
                onChange={(e) => setForm({ ...form, ideaSource: e.target.value })} placeholder="cth. ADV ngobrol saat meeting" />
            </Field>
            <Field label="Penerima ide di tim" id="wp-receiver">
              <input id="wp-receiver" className="field-input" value={form.ideaReceivedBy}
                onChange={(e) => setForm({ ...form, ideaReceivedBy: e.target.value })} placeholder="cth. Hilal" />
            </Field>
          </div>
          {CLARITY_QUESTIONS.map((q) => (
            <Field key={q.key} label={q.label} id={`wp-q-${q.key}`} hint={q.hint}>
              <textarea id={`wp-q-${q.key}`} className="field-input" rows={2} value={form[q.key]}
                onChange={(e) => setForm({ ...form, [q.key]: e.target.value })} />
            </Field>
          ))}
          <EditButtons busy={busy} onCancel={() => setEditing(false)} />
        </form>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 2. Satu objektif, anggaran, orang per divisi, repo
// ---------------------------------------------------------------------------

const teamForm = (wp: ProjectWorkplan) => ({ objectiveStatement: wp.objectiveStatement, budgetRp: wp.budgetRp, repoUrl: wp.repoUrl, people: wp.people });

function ObjectiveTeamSection({ idea, wp, canEdit, canPropose, onSaved }: SectionProps & { canPropose: boolean }) {
  const { busy, error, save, clearError } = useIdeaSave(idea.id, onSaved);
  const [editing, setEditing] = useState(false);
  const [objective, setObjective] = useState(wp.objectiveStatement);
  const [budget, setBudget] = useState(wp.budgetRp == null ? "" : String(wp.budgetRp));
  const [repoUrl, setRepoUrl] = useState(wp.repoUrl);
  const [people, setPeople] = useState<WorkplanPerson[]>(wp.people.length ? wp.people : [{ division: "", name: "" }]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [opened, setOpened] = useState(() => teamForm(wp));

  function open() {
    setOpened(teamForm(wp));
    setObjective(wp.objectiveStatement);
    setBudget(wp.budgetRp == null ? "" : String(wp.budgetRp));
    setRepoUrl(wp.repoUrl);
    setPeople(wp.people.length ? wp.people : [{ division: "", name: "" }]);
    setLocalError(null);
    clearError();
    setEditing(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const budgetNum = budget.trim() === "" ? null : Number(budget.replace(/[.\s]/g, ""));
    if (budgetNum != null && (!Number.isFinite(budgetNum) || budgetNum < 0)) {
      setLocalError("Anggaran harus angka rupiah tanpa huruf, cth. 1500000.");
      return;
    }
    if (repoUrl.trim() && !githubCommitsUrl(repoUrl)) {
      setLocalError("Link repo harus berbentuk https://github.com/<pemilik>/<repo>.");
      return;
    }
    const cleanPeople = people
      .map((p) => ({ division: p.division.trim(), name: p.name.trim() }))
      .filter((p) => p.division || p.name);
    const peopleDivisions = cleanPeople.map((p) => p.division).filter(Boolean);
    const edited = { objectiveStatement: objective.trim(), budgetRp: budgetNum, repoUrl: repoUrl.trim(), people: cleanPeople };
    const ok = await save((fresh, freshIdea) => {
      const changed = changedFields(opened, edited, teamForm(fresh));
      if (!changed) return null;
      return {
        workplan: { ...fresh, ...changed },
        ...(peopleDivisions.length ? { involvedDivisions: mergeDivisions(freshIdea.involvedDivisions ?? [], peopleDivisions) } : {}),
      };
    });
    if (ok) setEditing(false);
  }

  const commits = githubCommitsUrl(wp.repoUrl);

  return (
    <Card id="wp-objective" title="Objektif & tim proyek">
      <p className="text-xs text-muted-foreground">
        Satu proyek = satu objektif. Permintaan fitur tambahan bukan ditempel ke proyek ini, tapi diajukan sebagai ide baru.
        Proyek dianggap selesai bila sudah dipakai user penerima.
      </p>
      {wp.parentIdeaId ? (
        <p className="text-sm">
          Turunan dari ide{" "}
          <Link className="link" href={`/bdpm/proyek/${wp.parentIdeaId}`}>sebelumnya</Link>.
        </p>
      ) : null}
      {!editing ? (
        <>
          <ReadList
            items={[
              ["Objektif (satu kalimat)", wp.objectiveStatement || null],
              ["User penerima (selesai = dipakai mereka)", idea.recipientUser ?? null],
              ["Anggaran", wp.budgetRp == null ? null : formatRupiah(wp.budgetRp)],
            ]}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted-foreground">Orang per divisi terlibat</p>
            {wp.people.length === 0 ? (
              <p className="text-sm">- <span className="text-muted-foreground">(tentukan sejak awal, cth. ADV siapa, CS siapa)</span></p>
            ) : (
              <ul className="mt-1 flex flex-col gap-1 text-sm">
                {wp.people.map((p, i) => (
                  <li key={`${p.division}-${p.name}-${i}`} className="break-words">
                    <span className="font-semibold">{p.division || "—"}:</span> {p.name || "belum ditentukan"}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="text-sm">
            <p className="text-xs font-semibold text-muted-foreground">Repo GitHub</p>
            {commits ? (
              <a className="link break-all" href={commits} target="_blank" rel="noopener noreferrer">
                Lihat push/commit terbaru ↗
              </a>
            ) : (
              <span>-</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit ? <button type="button" className="chip" onClick={open}>Ubah objektif & tim</button> : null}
            {canPropose ? (
              <Link className="chip" href={`/bdpm/ide/baru?dari=${encodeURIComponent(idea.id)}`}>
                + Permintaan fitur baru → jadikan ide baru
              </Link>
            ) : null}
          </div>
        </>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormError message={localError ?? error} />
          <Field label="Objektif (satu kalimat)" id="wp-objective-text" hint="cth. Bikin motion untuk naikkan brand awareness VITAMI.">
            <textarea id="wp-objective-text" className="field-input" rows={2} value={objective} onChange={(e) => setObjective(e.target.value)} />
          </Field>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <Field label="Anggaran (Rp)" id="wp-budget">
              <input id="wp-budget" className="field-input" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="cth. 1500000" />
            </Field>
            <Field label="Link repo GitHub (opsional)" id="wp-repo">
              <input id="wp-repo" className="field-input" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} placeholder="https://github.com/REDIGMA-Team/..." />
            </Field>
          </div>
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="field-label">Orang per divisi terlibat</legend>
            {people.map((p, i) => (
              <div key={i} className="grid min-w-0 grid-cols-[1fr_1fr_auto] gap-2">
                <input aria-label={`Divisi baris ${i + 1}`} className="field-input" value={p.division} placeholder="Divisi, cth. ADV"
                  onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, division: e.target.value } : x)))} />
                <input aria-label={`Nama baris ${i + 1}`} className="field-input" value={p.name} placeholder="Nama orang"
                  onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <button type="button" className="chip" aria-label={`Hapus baris ${i + 1}`}
                  onClick={() => setPeople(people.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <div>
              <button type="button" className="chip" onClick={() => setPeople([...people, { division: "", name: "" }])}>+ Tambah orang</button>
            </div>
          </fieldset>
          <EditButtons busy={busy} onCancel={() => setEditing(false)} />
        </form>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 3. Alur kerja berurutan
// ---------------------------------------------------------------------------

function WorkflowSection({ idea, wp, canEdit, onSaved }: SectionProps) {
  const { busy, error, save } = useIdeaSave(idea.id, onSaved);
  const [newTitle, setNewTitle] = useState("");
  const steps = wp.steps;
  const pct = workflowProgress(steps);
  const undoIndex = lastDoneIndex(steps);

  /** Langkah dicari lagi di data terbaru, jadi yang berubah tetap langkah yang diklik. */
  const apply = (step: WorkplanStep, change: (steps: WorkplanStep[], index: number) => WorkplanStep[] | null) => {
    void save((fresh) => {
      const index = fresh.steps.findIndex((s) => s.id === step.id);
      if (index < 0 || fresh.steps[index].done !== step.done) return null;
      const next = change(fresh.steps, index);
      return next ? { workplan: { ...fresh, steps: next } } : null;
    });
  };

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const id = newEntryId("langkah");
    if (await save((fresh) => ({ workplan: { ...fresh, steps: addStep(fresh.steps, newTitle, id) ?? fresh.steps } }))) setNewTitle("");
  }

  return (
    <Card
      id="wp-flow"
      title="Alur kerja berurutan"
      badge={pct == null ? null : <span className="badge badge-proses">{steps.filter((s) => s.done).length}/{steps.length} langkah · {pct}%</span>}
    >
      <p className="text-xs text-muted-foreground">
        Kerjakan satu per satu. Langkah berikutnya terkunci sampai langkah sekarang selesai — jangan mikir UI/UX atau harga
        sebelum langkah awal beres. Bila progress manual kosong, tracker memakai persen ini.
      </p>
      <FormError message={error} />
      {steps.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada langkah. Contoh: observasi kompetitor → duplikat video → web → UI/UX → demo → penentuan harga.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {steps.map((step, i) => {
            const state = stepState(steps, i);
            return (
              <li key={step.id} className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border pb-2 text-sm last:border-b-0">
                <span className="w-6 text-xs font-bold text-muted-foreground">{i + 1}.</span>
                <span className={`min-w-0 flex-1 break-words ${state === "sekarang" ? "font-bold" : ""} ${state === "terkunci" ? "text-muted-foreground" : ""}`}>
                  {state === "selesai" ? "✓ " : state === "terkunci" ? "🔒 " : "▶ "}
                  {step.title}
                  {step.doneOn ? <span className="ml-1 text-xs text-muted-foreground">({formatTanggalId(step.doneOn)})</span> : null}
                </span>
                {canEdit ? <span className="chip-row">
                  {state === "sekarang" ? (
                    <button type="button" className="chip" disabled={busy} onClick={() => apply(step, (all, at) => toggleStep(all, at, todayWib()))}>Tandai selesai</button>
                  ) : null}
                  {state === "selesai" && i === undoIndex ? (
                    <button type="button" className="chip" disabled={busy} onClick={() => apply(step, (all, at) => toggleStep(all, at, todayWib()))}>Batal selesai</button>
                  ) : null}
                  {!step.done ? (
                    <>
                      <button type="button" className="chip" disabled={busy || !!steps[i - 1]?.done || i === 0} aria-label={`Naikkan ${step.title}`}
                        onClick={() => apply(step, (all, at) => moveStep(all, at, -1))}>↑</button>
                      <button type="button" className="chip" disabled={busy || i === steps.length - 1} aria-label={`Turunkan ${step.title}`}
                        onClick={() => apply(step, (all, at) => moveStep(all, at, 1))}>↓</button>
                      <button type="button" className="chip" disabled={busy} aria-label={`Hapus ${step.title}`}
                        onClick={() => apply(step, removeStep)}>✕</button>
                    </>
                  ) : null}
                </span> : null}
              </li>
            );
          })}
        </ol>
      )}
      {canEdit ? <form onSubmit={add} className="flex min-w-0 flex-wrap gap-2">
        <input aria-label="Langkah baru" className="field-input min-w-0 flex-1" value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)} placeholder="Tambah langkah, cth. Observasi kompetitor" />
        <button type="submit" className="btn-yellow" disabled={busy || !newTitle.trim()}>Tambah</button>
      </form> : null}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 4. Update progres (pengganti daily) + follow-up mingguan
// ---------------------------------------------------------------------------

function UpdatesSection({ idea, wp, canEdit, onSaved }: SectionProps) {
  const { busy, error, save } = useIdeaSave(idea.id, onSaved);
  const today = todayWib();
  const [on, setOn] = useState(today);
  const [note, setNote] = useState("");
  const [next, setNext] = useState("");
  const [blocker, setBlocker] = useState("");
  const [by, setBy] = useState(idea.picName ?? "");
  const [showAll, setShowAll] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);
  const updates = sortedUpdates(wp.updates);
  const stale = isStale(idea, today);
  const last = lastUpdateOn(wp);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!note.trim() || !on) return;
    setDateError(null);
    if (on > today) {
      setDateError(FUTURE_UPDATE);
      return;
    }
    const entry = { id: newEntryId("update"), on, note: note.trim(), by: by.trim() || "—", ...updateExtras(next, blocker) };
    if (await save((fresh) => ({ workplan: { ...fresh, updates: [...fresh.updates, entry] } }))) {
      setNote("");
      setNext("");
      setBlocker("");
    }
  }

  return (
    <Card
      id="wp-updates"
      title="Update progres"
      badge={stale ? <span className="badge badge-masalah">Perlu follow-up</span> : last ? <span className="badge badge-selesai">Update {formatTanggalId(last)}</span> : null}
    >
      <p className="text-xs text-muted-foreground">
        Catat kemajuan kapan saja (tidak harus harian). Proyek aktif tanpa update lebih dari 7 hari ditandai perlu follow-up
        di weekly Kamis. Isi agenda Weekly diambil dari sini, jadi cukup tulis sekali.
      </p>
      <FormError message={dateError ?? error} />
      {canEdit ? <form onSubmit={submit} noValidate className="grid min-w-0 gap-2 md:grid-cols-[150px_1fr_140px_auto]">
        <input aria-label="Tanggal update" type="date" max={today} className="field-input" value={on} onChange={(e) => setOn(e.target.value)} />
        <input aria-label="Isi update" className="field-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Apa yang selesai / berubah hari ini?" />
        <input aria-label="Oleh" className="field-input" value={by} onChange={(e) => setBy(e.target.value)} placeholder="Oleh" />
        <button type="submit" className="btn-yellow" disabled={busy || !note.trim() || !on}>Catat</button>
        <input aria-label="Berikutnya (opsional)" className="field-input md:col-span-2" value={next} onChange={(e) => setNext(e.target.value)} placeholder="Berikutnya mau apa? (opsional)" />
        <input aria-label="Kendala (opsional)" className="field-input md:col-span-2" value={blocker} onChange={(e) => setBlocker(e.target.value)} placeholder="Ada kendala? (opsional)" />
      </form> : null}
      {updates.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada update progres.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(showAll ? updates : updates.slice(0, 5)).map((u) => (
            <li key={u.id} className="border-b border-border pb-2 text-sm last:border-b-0">
              <span className="text-xs text-muted-foreground">{formatTanggalId(u.on)} · {u.by}</span>
              <p className="whitespace-pre-wrap break-words">{u.note}</p>
              {u.next ? <p className="break-words text-xs text-slate-600"><span className="font-semibold">Berikutnya:</span> {u.next}</p> : null}
              {u.blocker ? <p className="break-words text-xs text-red-700"><span className="font-semibold">Kendala:</span> {u.blocker}</p> : null}
            </li>
          ))}
        </ul>
      )}
      {updates.length > 5 ? (
        <div>
          <button type="button" className="chip" onClick={() => setShowAll(!showAll)}>
            {showAll ? "Tampilkan 5 terbaru" : `Tampilkan semua (${updates.length})`}
          </button>
        </div>
      ) : null}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 5. Keputusan hold (pesan atasan harus sampai ke tim)
// ---------------------------------------------------------------------------

const holdForm = (idea: IdeaDetail, wp: ProjectWorkplan) => ({ onHold: idea.onHold ?? false, reason: wp.holdReason, by: wp.holdDecidedBy });

function HoldSection({ idea, wp, canEdit, isAtasan, onSaved }: SectionProps & { isAtasan: boolean }) {
  const { busy, error, save, clearError } = useIdeaSave(idea.id, onSaved);
  const [editing, setEditing] = useState(false);
  const [onHold, setOnHold] = useState(idea.onHold ?? false);
  const [reason, setReason] = useState(wp.holdReason);
  const [decidedBy, setDecidedBy] = useState(wp.holdDecidedBy);
  const [localError, setLocalError] = useState<string | null>(null);
  const [opened, setOpened] = useState(() => holdForm(idea, wp));

  function open() {
    const now = holdForm(idea, wp);
    setOpened(now);
    setOnHold(now.onHold);
    setReason(now.reason);
    setDecidedBy(now.by);
    setLocalError(null);
    clearError();
    setEditing(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (onHold && !reason.trim()) {
      setLocalError("Tulis alasan hold supaya keputusan sampai ke tim.");
      return;
    }
    const edited = onHold ? { onHold, reason: reason.trim(), by: decidedBy.trim() } : { onHold, reason: "", by: "" };
    const id = newEntryId("keputusan");
    const ok = await save((fresh, freshIdea) => {
      const changed = changedFields(opened, edited, holdForm(freshIdea, fresh));
      if (!changed) return null;
      if (Object.keys(changed).length === 0) return {};
      return {
        workplan: changeHold(fresh, { hold: onHold, wasHold: freshIdea.onHold ?? false, reason: edited.reason, by: edited.by, today: todayWib(), id, byAtasan: isAtasan }),
        onHold,
      };
    });
    if (ok) setEditing(false);
  }

  return (
    <Card id="wp-hold" title="Keputusan lanjut / hold" badge={idea.onHold ? <span className="badge badge-masalah">Hold</span> : <span className="badge badge-selesai">Lanjut</span>}>
      <p className="text-xs text-muted-foreground">
        Keputusan &quot;dibukukan dulu&quot; wajib dicatat dengan alasan dan siapa yang memutuskan, agar tim tidak terus mengerjakan
        proyek yang sebenarnya sudah ditahan. Untuk stop permanen, catat Usul stop di menu Weekly, lalu atasan memutuskan.
      </p>
      {!editing ? (
        <>
          {idea.onHold ? (
            <ReadList
              items={[
                ["Alasan hold", wp.holdReason || null],
                ["Diputuskan oleh", wp.holdDecidedBy || null],
                ["Sejak", wp.holdSince ? formatTanggalId(wp.holdSince) : null],
              ]}
            />
          ) : (
            <p className="text-sm">Proyek berjalan (tidak hold).</p>
          )}
          {wp.decisions.length > 0 ? (
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">Riwayat keputusan</p>
              <ul className="mt-1 flex flex-col gap-1 text-sm">
                {[...wp.decisions].sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id)).slice(0, 5).map((d) => (
                  <li key={d.id} className="break-words">
                    <span className="text-xs text-muted-foreground">{formatTanggalId(d.on)} · {d.by} · </span>
                    <span className="font-semibold">{DECISION_KIND_LABELS[d.decision]}</span>
                    {d.note ? ` — ${d.note}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {canEdit ? (
            <div>
              <button type="button" className="chip" onClick={open}>Ubah keputusan</button>
            </div>
          ) : null}
        </>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormError message={localError ?? error} />
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={onHold} onChange={(e) => setOnHold(e.target.checked)} />
            Hold / dibukukan dulu
          </label>
          {onHold ? (
            <>
              <Field label="Alasan hold" id="wp-hold-reason">
                <textarea id="wp-hold-reason" className="field-input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="cth. Fokus UNISA dulu" />
              </Field>
              <Field label="Diputuskan oleh" id="wp-hold-by">
                <input id="wp-hold-by" className="field-input" value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)} placeholder="cth. Atasan" />
              </Field>
            </>
          ) : null}
          <EditButtons busy={busy} onCancel={() => setEditing(false)} />
        </form>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// 6. Serah terima: demo ke user → pantau 1–2 minggu → dipakai user → Data IT
// ---------------------------------------------------------------------------

function HandoverSection({ idea, wp, canEdit, onSaved }: SectionProps) {
  const { busy, error, save, clearError } = useIdeaSave(idea.id, onSaved);
  const [editing, setEditing] = useState(false);
  const [opened, setOpened] = useState(wp.handover);
  const [form, setForm] = useState(wp.handover);
  const today = todayWib();
  const status = handoverStatus(wp.handover, today);
  const days = monitoringDays(wp.handover, today);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const edited = { ...form, demoToUserOn: form.demoToUserOn || null, notes: form.notes.trim() };
    const ok = await save((fresh) => {
      const changed = changedFields(opened, edited, fresh.handover);
      return changed ? { workplan: { ...fresh, handover: { ...fresh.handover, ...changed } } } : null;
    });
    if (ok) setEditing(false);
  }

  return (
    <Card
      id="wp-handover"
      title="Serah terima ke user"
      badge={<span className={`badge ${status === "siap_tutup" ? "badge-selesai" : status === "lewat_pantau" ? "badge-masalah" : "badge-proses"}`}>{HANDOVER_LABELS[status]}</span>}
    >
      <p className="text-xs text-muted-foreground">
        Pemantauan: user sudah memakai/demo produk, dipantau 1–2 minggu. Selesai artinya sudah dipakai user dan maintenance
        diserahkan ke tim Data IT, bukan dipegang Corporate Development.
      </p>
      {!editing ? (
        <>
          <ReadList
            items={[
              ["Demo ke user", wp.handover.demoToUserOn ? `${formatTanggalId(wp.handover.demoToUserOn)}${days != null ? ` (${days} hari lalu)` : ""}` : null],
              ["Sudah dipakai user", wp.handover.usedByUser ? "Ya" : "Belum"],
              ["Maintenance diserahkan ke Data IT", wp.handover.maintenanceToDataIt ? "Ya" : "Belum"],
              ["Catatan", wp.handover.notes || null],
            ]}
          />
          {canEdit ? (
            <div>
              <button type="button" className="chip" onClick={() => { setOpened(wp.handover); setForm(wp.handover); clearError(); setEditing(true); }}>Ubah serah terima</button>
            </div>
          ) : null}
        </>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormError message={error} />
          <Field label="Tanggal demo ke user" id="wp-demo-on">
            <input id="wp-demo-on" type="date" className="field-input" value={form.demoToUserOn ?? ""}
              onChange={(e) => setForm({ ...form, demoToUserOn: e.target.value || null })} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.usedByUser} onChange={(e) => setForm({ ...form, usedByUser: e.target.checked })} />
            Sudah benar-benar dipakai user penerima
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.maintenanceToDataIt} onChange={(e) => setForm({ ...form, maintenanceToDataIt: e.target.checked })} />
            Maintenance sudah diserahkan ke tim Data IT
          </label>
          <Field label="Catatan" id="wp-handover-notes">
            <textarea id="wp-handover-notes" className="field-input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <EditButtons busy={busy} onCancel={() => setEditing(false)} />
        </form>
      )}
    </Card>
  );
}

export function WorkplanPanel({
  idea,
  canEdit,
  canPropose,
  isAtasan = false,
  onSaved,
  part = "semua",
}: {
  idea: IdeaDetail;
  /** Boleh mengubah proyek ini (aturan server: atasan, atau BD/PM yang ditugaskan, dan proyek masih aktif). */
  canEdit: boolean;
  /** Boleh mengajukan ide baru (peran BD). */
  canPropose: boolean;
  /** Keputusan atasan ikut menjawab usul stop yang menunggu. */
  isAtasan?: boolean;
  onSaved: () => void;
  /** "ringkasan" = kejelasan, objektif & tim, keputusan; "kerja" = alur kerja, update, serah terima */
  part?: "semua" | "ringkasan" | "kerja";
}) {
  const wp = normalizeWorkplan(idea.workplan);
  const props = { idea, wp, canEdit, onSaved };
  const ringkasan = part !== "kerja";
  const kerja = part !== "ringkasan";
  // Setelah demo ke user, kartu serah terima tetap tampil walau proyek dikembalikan ke Pelaksanaan.
  const showHandover = HANDOVER_STAGES.includes(idea.currentStage) || wp.handover.demoToUserOn !== null;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      {ringkasan ? <ClaritySection {...props} /> : null}
      {ringkasan ? <ObjectiveTeamSection {...props} canPropose={canPropose} /> : null}
      {ringkasan ? <HoldSection {...props} isAtasan={isAtasan} /> : null}
      {kerja ? <WorkflowSection {...props} /> : null}
      {kerja ? <UpdatesSection {...props} /> : null}
      {kerja && showHandover ? <HandoverSection {...props} /> : null}
    </div>
  );
}
