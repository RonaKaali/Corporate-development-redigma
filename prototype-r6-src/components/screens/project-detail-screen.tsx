"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageFrame } from "@/components/shell";
import { DbGate, Field, FormError, TEXTAREA, CharCount, StageBadge, PrdBadge, RagBadge, LateBadge, ProgressBar, formatRp, formatDate, formatDateTime, Section } from "@/components/ui";
import { EmptyState } from "@/components/screen-state";
import { PhaseStepper } from "@/components/screens/project-stepper";
import { ProjectActivity } from "@/components/screens/project-activity";
import { ProjectNotulensi } from "@/components/screens/project-notulensi";
import { BrainstormSummary, IdentitasSummary, StepBrainstorm, StepIde, StepIdentitas, StepPilihBrainstorm, StepWawancara, TaskList } from "@/components/screens/flow-steps";
import {
  isLate,
  daysLeft,
  prdStatusOf,
  memberName,
  can,
  allPhasesComplete,
  STAGE_LABELS,
  STEP_OF,
  PRD_STATUS_LABELS,
  PRIORITY_LABELS,
  ROLE_LABELS,
  setPrdStatus,
  closeProject,
  setArchived,
} from "@/lib/rd/domain";
import { CLOSING_CHECKLIST, CLOSING_ROLES, LIMITS, PRD_STATUS_MODE } from "@/lib/rd/config";
import { mutate, useActor } from "@/lib/rd/store";
import type { Actor, Closing, Db, PrdStatus, Project, Stage } from "@/lib/rd/types";

export function ProjectDetailScreen({ id }: { id: string }) {
  const router = useRouter();

  return (
    <PageFrame title="Detail proyek" back={{ href: "/projects/", label: "Proyek" }}>
      <DbGate rows={5}>
        {(db) => {
          const project = db.projects.find((p) => p.id === id);
          if (!project) {
            return (
              <EmptyState
                title="Proyek tidak ditemukan"
                description="Proyek ini belum ada di data contoh browser ini. Mungkin data sudah direset."
                action="Kembali ke daftar proyek"
                onAction={() => router.push("/projects/")}
                icon={
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                }
              />
            );
          }
          return <DetailContent db={db} project={project} />;
        }}
      </DbGate>
    </PageFrame>
  );
}

function DetailContent({ db, project: p }: { db: Db; project: Project }) {
  const actor = useActor();
  const [tab, setTab] = useState<"alur" | "notulensi">("alur");
  const now = new Date();
  const late = isLate(p, now);
  const left = daysLeft(p, now);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* 1. Header ocard */}
      <HeaderCard db={db} project={p} actor={actor} now={now} late={late} left={left} />

      {/* 2. Step tracker (7 steps) */}
      <StepTracker stage={p.stage} rejection={p.rejection} ditunda={p.prdStatus === "ditunda"} />

      {/* 3. Tabs: Alur proyek | Notulensi */}
      <div className="chip-row" role="group" aria-label="Bagian proyek">
        <button type="button" aria-controls="panel-alur" aria-pressed={tab === "alur"} className="chip" onClick={() => setTab("alur")}>
          Alur proyek
        </button>
        <button type="button" aria-controls="panel-notulensi" aria-pressed={tab === "notulensi"} className="chip" onClick={() => setTab("notulensi")}>
          Notulensi ({p.notulensi.length})
        </button>
      </div>

      {tab === "notulensi" ? (
        <div id="panel-notulensi" className="min-w-0">
          <ProjectNotulensi db={db} project={p} />
        </div>
      ) : (
        <div id="panel-alur" className="flex min-w-0 flex-col gap-4">
          <StagePanel db={db} project={p} actor={actor} now={now} />
          <ArchiveSection db={db} project={p} actor={actor} />
          <details className="ocard min-w-0">
            <summary className="cursor-pointer text-sm font-bold text-foreground">Dokumen langkah 1-6</summary>
            <div className="mt-4 flex min-w-0 flex-col gap-4 border-t border-border pt-4 text-sm">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-semibold text-muted-foreground">1 Ide besar · {p.idea.proposer}{p.idea.division ? ` (${p.idea.division})` : ""}</span>
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{p.idea.bigIdea}</p>
              </div>
              {p.interview ? (
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-semibold text-muted-foreground">2 Wawancara · {formatDate(p.interview.date)} · {memberName(db, p.interview.byId)}</span>
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{p.interview.notes}</p>
                </div>
              ) : null}
              {p.brainstormAcc ? <p className="text-muted-foreground">3 ACC ke Brainstorm oleh {memberName(db, p.brainstormAcc.byId)} · {formatDateTime(p.brainstormAcc.at)}</p> : null}
              {p.brainstorm ? <BrainstormSummary b={p.brainstorm} db={db} /> : null}
              {p.pmAcc ? <p className="text-muted-foreground">5 ACC atasan oleh {memberName(db, p.pmAcc.byId)}, PIC PM {memberName(db, p.pmId)} · {formatDateTime(p.pmAcc.at)}</p> : null}
              {p.identitas ? <IdentitasSummary i={p.identitas} db={db} /> : null}
            </div>
          </details>
        </div>
      )}

      {/* 6. Riwayat tahap */}
      <Section title="Riwayat tahap" id="riwayat-tahap">
        <div className="mt-3 flex min-w-0 flex-col gap-3">
          {p.transitions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada riwayat transisi tahap.</p>
          ) : (
            [...p.transitions].reverse().map((t, idx) => (
              <div key={idx} className="flex min-w-0 flex-col gap-1 border-b border-border pb-3 last:border-b-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm">
                    {t.from ? STAGE_LABELS[t.from] : "Baru"} → {STAGE_LABELS[t.to]}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {memberName(db, t.byId)} · {formatDateTime(t.at)}
                  </span>
                </div>
                {t.note ? <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{t.note}</p> : null}
              </div>
            ))
          )}
        </div>
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Header Card with Summary Expand/Collapse and PRD Status Selector
// ---------------------------------------------------------------------------
function HeaderCard({
  db,
  project: p,
  actor,
  now: _now,
  late,
  left,
}: {
  db: Db;
  project: Project;
  actor: Actor;
  now: Date;
  late: boolean;
  left: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const isLongSummary = p.summary.length > 280;

  const handlePrdChange = (newStatus: PrdStatus) => {
    setErr(null);
    const res = mutate((database, act, cur) => setPrdStatus(database, act, p.id, newStatus, cur));
    if (!res.ok) setErr(res.error);
  };

  const membersJoined = p.memberIds.map((id) => memberName(db, id)).join(", ") || "-";

  return (
    <div className="ocard flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="text-xl font-extrabold break-words [overflow-wrap:anywhere] flex-1 min-w-[200px]">{p.title}</h2>
          {p.archived ? <span className="badge badge-kirim">Arsip</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StageBadge stage={p.stage} />
          <PrdBadge status={prdStatusOf(p)} />
          <RagBadge rag={p.rag} />
          <LateBadge late={late} />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <p className={`text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${!expanded && isLongSummary ? "line-clamp-4" : ""}`}>
          {p.summary}
        </p>
        {isLongSummary ? (
          <button type="button" className="link text-xs self-start mt-1" onClick={() => setExpanded(!expanded)}>
            {expanded ? "Ringkas" : "Tampilkan semua"}
          </button>
        ) : null}
      </div>

      {PRD_STATUS_MODE === "manual" && can(actor, ["bd", "pm", "atasan"]) ? (
        <div className="flex flex-wrap items-center gap-2 border-y border-border py-2">
          <span className="text-xs font-semibold">Status PRD (manual)</span>
          <select
            className="field-input !h-11 !w-auto !text-sm"
            value={p.prdStatus}
            onChange={(e) => handlePrdChange(e.target.value as PrdStatus)}
            aria-label="Status PRD"
          >
            {Object.entries(PRD_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          {err ? <span className="text-xs text-danger">{err}</span> : null}
        </div>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm md:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Kategori</dt>
          <dd className="font-semibold break-words [overflow-wrap:anywhere]">{p.category}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Prioritas</dt>
          <dd className="font-semibold">{PRIORITY_LABELS[p.priority]}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">PIC</dt>
          <dd className="font-semibold break-words [overflow-wrap:anywhere]">{memberName(db, p.picId)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">PM</dt>
          <dd className="font-semibold break-words [overflow-wrap:anywhere]">{memberName(db, p.pmId)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Atasan</dt>
          <dd className="font-semibold break-words [overflow-wrap:anywhere]">{memberName(db, p.atasanId)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">BD</dt>
          <dd className="font-semibold break-words [overflow-wrap:anywhere]">{memberName(db, p.bdId)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Pengusul</dt>
          <dd className="font-semibold break-words [overflow-wrap:anywhere]">{p.proposer}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Mulai</dt>
          <dd className="font-semibold">{formatDate(p.startDate)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Target</dt>
          <dd className="font-semibold">
            {formatDate(p.targetDate)}
            {p.stage !== "selesai" && p.stage !== "tidak_dilanjutkan" ? (
              <span className={`text-xs block font-normal ${late ? "text-danger" : "text-muted-foreground"}`}>
                {late ? `Lewat ${Math.abs(left)} hari` : `Sisa ${left} hari`}
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Anggaran</dt>
          <dd className="font-semibold">{formatRp(p.budgetRp)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-muted-foreground">Anggota</dt>
          <dd className="font-semibold break-words [overflow-wrap:anywhere]">{membersJoined}</dd>
        </div>
      </dl>

      {["pengerjaan", "selesai"].includes(p.stage) ? (
        <div className="mt-2 border-t border-border pt-3">
          <ProgressBar value={allPhasesComplete(p) || p.stage === "selesai" ? 100 : Math.round(p.phases.reduce((acc, ph) => acc + (ph.deliverables.length > 0 ? ph.deliverables.filter((d) => d.done).length / ph.deliverables.length : 0), 0) / Math.max(1, p.phases.length) * 100)} label="Progress hasil wajib" />
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Step tracker: Riski's 7 steps
// ---------------------------------------------------------------------------
const STEPS: { stage: Stage; label: string }[] = [
  { stage: "ide", label: "Ide masuk" },
  { stage: "wawancara", label: "Wawancara" },
  { stage: "pilih_brainstorm", label: "ACC ke Brainstorm" },
  { stage: "brainstorm_scqa", label: "Brainstorm SCQA" },
  { stage: "acc_identitas", label: "ACC + Identitas" },
  { stage: "perencanaan", label: "Perencanaan" },
  { stage: "pengerjaan", label: "Pelaksanaan" },
];

function StepTracker({ stage, rejection, ditunda }: { stage: Stage; rejection: Project["rejection"]; ditunda: boolean }) {
  const current = stage === "selesai" ? 8 : stage === "tidak_dilanjutkan" ? (rejection?.step ?? 0) : (STEP_OF[stage] ?? 0);
  return (
    <div className="ocard flex min-w-0 flex-col gap-2">
      <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Alur proyek</span>
      <ol className="flex flex-wrap items-center gap-2 text-xs">
        {STEPS.map((st, idx) => {
          const n = idx + 1;
          let cls = "border border-border text-muted-foreground";
          let text = `${n} ${st.label}`;
          if (stage === "tidak_dilanjutkan" && n === current) {
            cls = "badge-masalah";
            text = `${n} ${st.label} (no-go)`;
          } else if (n < current) {
            cls = "badge-selesai";
            text = `✓ ${text}`;
          } else if (n === current) {
            cls = ditunda ? "badge-masalah" : "badge-proses";
            if (ditunda) text = `${text} (ditunda)`;
          }
          return (
            <li key={st.stage}>
              <span className={`badge ${cls}`} aria-current={n === current && stage !== "tidak_dilanjutkan" ? "step" : undefined}>
                {text}
              </span>
            </li>
          );
        })}
        <li>
          <span className={`badge ${stage === "selesai" ? "badge-selesai" : "border border-border text-muted-foreground"}`}>{stage === "selesai" ? "✓ Tutup" : "Tutup"}</span>
        </li>
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Stage panel router
// ---------------------------------------------------------------------------
function StagePanel({ db, project: p, actor, now }: { db: Db; project: Project; actor: Actor; now: Date }) {
  switch (p.stage) {
    case "ide":
      return <StepIde project={p} actor={actor} />;
    case "wawancara":
      return <StepWawancara project={p} actor={actor} />;
    case "pilih_brainstorm":
      return <StepPilihBrainstorm project={p} actor={actor} />;
    case "brainstorm_scqa":
      return <StepBrainstorm project={p} actor={actor} />;
    case "acc_identitas":
      return <StepIdentitas db={db} project={p} actor={actor} />;
    case "perencanaan":
      return (
        <div className="flex min-w-0 flex-col gap-4">
          <TaskList db={db} project={p} actor={actor} step={6} />
          {p.identitas ? (
            <details className="ocard min-w-0">
              <summary className="cursor-pointer text-sm font-bold">Identitas Proyek</summary>
              <div className="mt-3">
                <IdentitasSummary i={p.identitas} db={db} />
              </div>
            </details>
          ) : null}
        </div>
      );
    case "pengerjaan":
      return <StagePengerjaan db={db} project={p} actor={actor} now={now} />;
    case "selesai":
      return <StageSelesai db={db} project={p} />;
    case "tidak_dilanjutkan":
      return <StageTidakDilanjutkan project={p} />;
    default:
      return null;
  }
}

// --- 7 Pelaksanaan (+ closing: one button, PM or BD, no atasan sign-off) ---
function StagePengerjaan({ db, project: p, actor }: { db: Db; project: Project; actor: Actor; now: Date }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Langkah 7 dari 7</span>
        <h2 className="text-base font-bold">Pelaksanaan</h2>
      </div>
      <PhaseStepper db={db} project={p} mode="kerja" />
      <TaskList db={db} project={p} actor={actor} step={7} />
      <ClosingSection project={p} actor={actor} />
      <ProjectActivity db={db} project={p} />
    </div>
  );
}

const CHECKLIST_ITEMS: { key: keyof Closing["checklist"]; label: string }[] = [
  { key: "serahTerima", label: "Serah terima selesai" },
  { key: "ujiAkhir", label: "Uji akhir selesai" },
  { key: "targetVsAktual", label: "Target dibanding aktual dicatat" },
  { key: "pelajaran", label: "Pelajaran dicatat" },
];

function ClosingSection({ project: p, actor }: { project: Project; actor: Actor }) {
  const [checklist, setChecklist] = useState<Closing["checklist"]>({ serahTerima: false, ujiAkhir: false, targetVsAktual: false, pelajaran: false });
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const allComplete = allPhasesComplete(p);
  const allowed = can(actor, CLOSING_ROLES);
  const who = CLOSING_ROLES.map((r) => ROLE_LABELS[r]).join(" atau ");

  const close = () => {
    setError(null);
    setFieldError({});
    if (!window.confirm("Tutup proyek ini? Status menjadi Selesai.")) return;
    const res = mutate((database, act, cur) => closeProject(database, act, p.id, checklist, notes, cur));
    if (!res.ok) {
      setError(res.error);
      if (res.field) setFieldError({ [res.field]: res.error });
    }
  };

  return (
    <Section title="Tutup proyek" id="tutup-proyek">
      {!allowed ? (
        <p className="text-sm text-muted-foreground">Proyek ditutup oleh {who}.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {!allComplete ? <p className="text-sm text-muted-foreground">Tombol aktif setelah semua hasil wajib di semua phase terpenuhi.</p> : null}
          {CLOSING_CHECKLIST && allComplete ? (
            <>
              <fieldset className="flex flex-col gap-2" aria-invalid={fieldError.checklist ? true : undefined}>
                <legend className="field-label">Checklist penutupan</legend>
                {CHECKLIST_ITEMS.map((item) => (
                  <label key={item.key} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={checklist[item.key]}
                      onChange={(e) => { setChecklist({ ...checklist, [item.key]: e.target.checked }); if (fieldError.checklist) { setFieldError({}); setError(null); } }}
                    />
                    {item.label}
                  </label>
                ))}
                {fieldError.checklist ? (
                  <p className="text-xs text-danger" role="alert">
                    {fieldError.checklist}
                  </p>
                ) : null}
              </fieldset>
              <Field label="Catatan penutupan" id="notes" error={fieldError.notes}>
                <textarea id="notes" className={TEXTAREA} value={notes} aria-invalid={fieldError.notes ? true : undefined} onChange={(e) => { setNotes(e.target.value); if (fieldError.notes) { setFieldError({}); setError(null); } }} />
                <CharCount value={notes} max={LIMITS.longText} />
              </Field>
            </>
          ) : null}
          <FormError message={error} />
          <div>
            <button type="button" className="btn-yellow disabled:cursor-not-allowed disabled:!opacity-50" disabled={!allComplete} onClick={close}>
              Tutup proyek
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}

// --- Selesai ---
function StageSelesai({ db, project: p }: { db: Db; project: Project }) {
  const c = p.closing;
  return (
    <div className="flex flex-col gap-4">
      <Section title="Penutupan" id="penutupan-selesai">
        <div className="flex flex-col gap-3 text-sm">
          {c ? (
            <>
              <ul className="flex flex-col gap-1">
                {CHECKLIST_ITEMS.map((item) => (
                  <li key={item.key}>
                    {c.checklist[item.key] ? "✓" : "–"} {item.label}
                  </li>
                ))}
              </ul>
              {c.notes ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{c.notes}</p> : null}
              <p className="text-xs text-muted-foreground">
                Ditutup oleh {memberName(db, c.closedById)} · {formatDateTime(c.closedAt)}
              </p>
            </>
          ) : (
            <p className="text-muted-foreground">Proyek selesai.</p>
          )}
        </div>
      </Section>
      <PhaseStepper db={db} project={p} mode="baca" />
    </div>
  );
}

// --- Tidak Dilanjutkan ---
function StageTidakDilanjutkan({ project: p }: { project: Project }) {
  return (
    <Section title="Kabar Tolakan" id="kabar-tolakan">
      <div className="mt-3 flex flex-col gap-2 text-sm">
        {p.rejection ? (
          <>
            <p className="font-semibold text-danger">No-go di langkah {p.rejection.step} {STEPS[p.rejection.step - 1]?.label ?? ""}</p>
            <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{p.rejection.reason}</p>
            <p className="text-xs text-muted-foreground">{formatDateTime(p.rejection.at)}</p>
          </>
        ) : null}
        <p className="text-xs text-muted-foreground mt-2">Kabar tolakan dikirim ke pengusul: {p.proposer}.</p>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 4. Archive Section
// ---------------------------------------------------------------------------
function ArchiveSection({ db: _db, project: p, actor }: { db: Db; project: Project; actor: Actor }) {
  const [error, setError] = useState<string | null>(null);

  if (!["selesai", "tidak_dilanjutkan"].includes(p.stage)) return null;
  if (!can(actor, ["bd", "pm", "atasan"])) return null;

  const handleArchiveToggle = () => {
    setError(null);
    const nextArchived = !p.archived;
    if (nextArchived) {
      if (!window.confirm("Arsipkan proyek ini? Proyek pindah ke tab Arsip.")) return;
    }
    const res = mutate((database, act, cur) => setArchived(database, act, p.id, nextArchived, cur));
    if (!res.ok) setError(res.error);
  };

  return (
    <Section title="Arsip" id="arsip-section">
      <div className="mt-2 flex flex-col gap-2">
        <FormError message={error} />
        <div>
          <button type="button" className="chip" onClick={handleArchiveToggle}>
            {p.archived ? "Keluarkan dari arsip" : "Arsipkan proyek"}
          </button>
        </div>
      </div>
    </Section>
  );
}
