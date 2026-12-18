"use client";

/**
 * Step panels for Riski's 7-step flow (cut r5). Layouts of Brainstorm SCQA and Identitas Proyek follow
 * ref-riski/template-scqa.png and ref-riski/form-identitas-proyek.png. Field lists are arrays at the top
 * (SCQA_FIELDS, IDENTITAS_TEXT_FIELDS) so the layout is easy to adjust.
 */
import { useState, type FormEvent, type ReactNode } from "react";
import { CharCount, Field, FormError, SubmitButton, TEXTAREA, formatDate, formatDateTime } from "@/components/ui";
import {
  PROJECT_TYPE_LABELS,
  LIMITS,
  TEMPLATE_IDENTITAS_URL,
  TEMPLATE_SCQA_URL,
  UPLOAD_ACCEPT,
  APPROVER_ROLE,
  BRAINSTORM_ROLE,
  IDENTITAS_ROLE,
  INTERVIEW_ROLE,
  TASK_ROLE,
} from "@/lib/rd/config";
import {
  ROLE_LABELS,
  TASK_STATUS_LABELS,
  addTask,
  approveWithPm,
  can,
  decideBrainstorm,
  memberName,
  removeTask,
  setTaskStatus,
  startInterview,
  startPelaksanaan,
  submitBrainstorm,
  submitIdentitas,
  submitInterview,
  todayStr,
  type BrainstormInput,
  type IdentitasInput,
} from "@/lib/rd/domain";
import { mutate } from "@/lib/rd/store";
import type { Actor, Db, Project, ProjectType, Result, TaskStatus } from "@/lib/rd/types";

type Errors = Record<string, string>;

/** Run a mutation and split the result into a form error or a field error. */
function useRun() {
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const run = (fn: (db: Db, a: Actor, now: Date) => Result<Db>): boolean => {
    setErrors({});
    setFormError(null);
    const res = mutate(fn);
    if (res.ok) return true;
    if (res.field) {
      setErrors({ [res.field]: res.error });
      const el = document.getElementById(res.field);
      el?.focus();
    } else setFormError(res.error);
    return false;
  };
  const clear = (k: string) => setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));
  return { errors, formError, run, clear };
}

function Waiting({ role, what }: { role: keyof typeof ROLE_LABELS; what: string }) {
  return <p className="mt-2 text-sm text-muted-foreground">Menunggu {ROLE_LABELS[role]} {what}. Ganti peran di banner prototipe untuk mencoba.</p>;
}

function StepHead({ n, title, children }: { n: number; title: string; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Langkah {n} dari 7</span>
      <h2 className="text-base font-bold">{title}</h2>
      {children ? <p className="text-sm text-muted-foreground">{children}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1 Ide masuk
// ---------------------------------------------------------------------------
export function StepIde({ project: p, actor }: { project: Project; actor: Actor }) {
  const { formError, run } = useRun();
  return (
    <section className="ocard flex min-w-0 flex-col gap-3" aria-label="Langkah 1 Ide masuk">
      <StepHead n={1} title="Ide masuk">
        Ide dari {p.idea.proposer}
        {p.idea.division ? ` (${p.idea.division})` : ""}. Langkah berikutnya: BD menghubungi pengusul untuk wawancara.
      </StepHead>
      {can(actor, [INTERVIEW_ROLE]) ? (
        <div className="flex flex-col gap-2">
          <FormError message={formError} />
          <div>
            <button type="button" className="btn-yellow" onClick={() => run((db, a, now) => startInterview(db, a, p.id, now))}>
              Mulai wawancara
            </button>
          </div>
        </div>
      ) : (
        <Waiting role={INTERVIEW_ROLE} what="mengambil ide ini untuk wawancara" />
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 2 Wawancara
// ---------------------------------------------------------------------------
export function StepWawancara({ project: p, actor }: { project: Project; actor: Actor }) {
  const { errors, formError, run, clear } = useRun();
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(todayStr(new Date()));
  const [reason, setReason] = useState("");
  const allowed = can(actor, [INTERVIEW_ROLE]);
  const go = (result: "lanjut" | "no_go") => run((db, a, now) => submitInterview(db, a, p.id, { notes, date }, result, reason, now));
  return (
    <section className="ocard flex min-w-0 flex-col gap-4" aria-label="Langkah 2 Wawancara">
      <StepHead n={2} title="Wawancara">Tindak lanjut dengan pengusul ({p.idea.proposer}). Catat hasilnya, lalu putuskan lanjut atau no-go.</StepHead>
      {!allowed ? (
        <Waiting role={INTERVIEW_ROLE} what="mencatat hasil wawancara" />
      ) : (
        <form noValidate className="flex min-w-0 flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
          <Field label="Tanggal wawancara" id="date" error={errors.date}>
            <input id="date" type="date" className="field-input" value={date} max={todayStr(new Date())} aria-invalid={errors.date ? true : undefined} onChange={(e) => { setDate(e.target.value); clear("date"); }} />
          </Field>
          <Field label="Catatan wawancara" id="notes" error={errors.notes}>
            <textarea id="notes" className={TEXTAREA} value={notes} aria-invalid={errors.notes ? true : undefined} onChange={(e) => { setNotes(e.target.value); clear("notes"); }} placeholder="Masalahnya apa, siapa yang terdampak, seberapa sering terjadi..." />
            <CharCount value={notes} max={LIMITS.longText} />
          </Field>
          <Field label="Alasan (wajib kalau no-go)" id="reason" error={errors.reason}>
            <input id="reason" type="text" className="field-input" value={reason} aria-invalid={errors.reason ? true : undefined} onChange={(e) => { setReason(e.target.value); clear("reason"); }} />
          </Field>
          <FormError message={formError} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-yellow" onClick={() => go("lanjut")}>
              Lanjut
            </button>
            <button type="button" className="chip text-danger" onClick={() => go("no_go")}>
              No-go
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3 Pilih untuk brainstorm (atasan)
// ---------------------------------------------------------------------------
export function StepPilihBrainstorm({ project: p, actor }: { project: Project; actor: Actor }) {
  const { errors, formError, run, clear } = useRun();
  const [reason, setReason] = useState("");
  const allowed = can(actor, [APPROVER_ROLE]);
  const ditunda = p.prdStatus === "ditunda";
  const go = (d: "acc" | "tunda" | "tolak") => run((db, a, now) => decideBrainstorm(db, a, p.id, d, reason, now));
  return (
    <section className="ocard flex min-w-0 flex-col gap-4" aria-label="Langkah 3 Pilih untuk brainstorm">
      <StepHead n={3} title="Pilih untuk brainstorm">Atasan memilih ide yang sudah diwawancarai untuk masuk Brainstorm SCQA.</StepHead>
      {ditunda ? <p className="alert-error" role="status">Ide ini sedang ditunda. ACC ke Brainstorm untuk melanjutkan.</p> : null}
      {p.interview ? (
        <div className="rounded-xl bg-muted p-3 text-sm">
          <p className="text-xs font-bold text-muted-foreground">Catatan wawancara · {formatDate(p.interview.date)}</p>
          <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{p.interview.notes}</p>
        </div>
      ) : null}
      {!allowed ? (
        <Waiting role={APPROVER_ROLE} what="memutuskan" />
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          <Field label="Alasan (wajib kalau tunda atau tolak)" id="reason" error={errors.reason}>
            <input id="reason" type="text" className="field-input" value={reason} aria-invalid={errors.reason ? true : undefined} onChange={(e) => { setReason(e.target.value); clear("reason"); }} />
          </Field>
          <FormError message={formError} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-yellow" onClick={() => go("acc")}>
              ACC ke Brainstorm
            </button>
            {!ditunda ? (
              <button type="button" className="chip" onClick={() => go("tunda")}>
                Tunda
              </button>
            ) : null}
            <button type="button" className="chip text-danger" onClick={() => go("tolak")}>
              Tolak
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4 Brainstorm SCQA
// ---------------------------------------------------------------------------
/** Definitions from ref-riski/template-scqa.png. */
const SCQA_FIELDS: { key: "situation" | "complication" | "question" | "answer"; label: string; hint: string }[] = [
  { key: "situation", label: "Situation (Situasi)", hint: "Kondisi awal, konteks, atau fakta yang sudah disepakati bersama audiens." },
  { key: "complication", label: "Complication (Komplikasi)", hint: "Masalah, perubahan, hambatan, atau peluang baru yang mengganggu situasi tersebut dan memicu urgensi." },
  { key: "question", label: "Question (Pertanyaan)", hint: "Pertanyaan inti yang muncul akibat komplikasi dan perlu dijawab." },
  { key: "answer", label: "Answer (Jawaban)", hint: "Solusi, rekomendasi, atau kesimpulan utama untuk menjawab pertanyaan tersebut." },
];
const SCQA_EXAMPLE = [
  "S -> tiga tahun terakhir tumbuh konsisten, basis pelanggan loyal",
  "C -> enam bulan terakhir penjualan turun 20%, terutama pelanggan lama berhenti membeli",
  "Q -> apa penyebab utama pelanggan pergi, dan tindakan apa yang harus dilakukan?",
  "A -> perusahaan harus segera memperbaiki sistem pengiriman",
];

function DownloadLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} download className="chip self-start" data-testid={`unduh-${href.split("/").pop()}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />
      </svg>
      {label}
    </a>
  );
}

export function StepBrainstorm({ project: p, actor }: { project: Project; actor: Actor }) {
  const { errors, formError, run, clear } = useRun();
  const [mode, setMode] = useState<"upload" | "web">("web");
  const [v, setV] = useState<BrainstormInput>({ mode: "web", fileName: "", situation: "", complication: "", question: "", answer: "", pyramidAnswer: "", reasons: "", proofs: "" });
  const allowed = can(actor, [BRAINSTORM_ROLE]);
  const set = (k: keyof BrainstormInput, val: string) => {
    setV((x) => ({ ...x, [k]: val }));
    clear(k);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run((db, a, now) => submitBrainstorm(db, a, p.id, { ...v, mode }, now));
  };
  return (
    <section className="ocard flex min-w-0 flex-col gap-4" aria-label="Langkah 4 Brainstorm SCQA">
      <StepHead n={4} title="Brainstorm SCQA">
        Jelaskan usulan ke orang yang belum tahu konteks. Isi SCQA dulu, setelah paham konteks baru masuk Pyramid Principle: jawaban, alasan, bukti.
      </StepHead>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
        {SCQA_FIELDS.map((f) => (
          <li key={f.key}>
            <strong>{f.label}:</strong> {f.hint}
          </li>
        ))}
      </ul>
      <details className="rounded-xl bg-muted p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Contoh</summary>
        <p className="mt-2 text-xs text-muted-foreground">SCQA Framework (cara menjelaskan ke orang yang belum tahu konteks): Situation, Complication, Question, Answer</p>
        <ul className="mt-1 flex flex-col gap-0.5">
          {SCQA_EXAMPLE.map((l) => (
            <li key={l} className="break-words">{l}</li>
          ))}
        </ul>
        <p className="mt-1">Setelah paham konteks, baru masuk ke Pyramid Principle -&gt; jawaban, alasan, bukti.</p>
      </details>
      <DownloadLink href={TEMPLATE_SCQA_URL} label="Unduh template SCQA (.docx)" />
      {!allowed ? (
        <Waiting role={BRAINSTORM_ROLE} what="mengisi Brainstorm SCQA" />
      ) : (
        <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4 border-t border-border pt-4">
          <div className="chip-row" role="group" aria-label="Cara mengisi">
            <button type="button" className="chip" aria-pressed={mode === "upload"} onClick={() => setMode("upload")}>
              Unggah file terisi
            </button>
            <button type="button" className="chip" aria-pressed={mode === "web"} onClick={() => setMode("web")}>
              Isi di web
            </button>
          </div>
          {mode === "upload" ? (
            <Field label="File template yang sudah diisi" id="file" error={errors.file} hint="Prototipe: hanya nama file yang disimpan, file tidak diunggah ke mana pun.">
              <input
                id="file"
                type="file"
                accept={UPLOAD_ACCEPT}
                className="field-input h-auto py-2 text-sm"
                aria-invalid={errors.file ? true : undefined}
                onChange={(e) => set("fileName", e.target.files?.[0]?.name ?? "")}
              />
              {v.fileName ? <p className="text-xs break-all">Dipilih: {v.fileName}</p> : null}
            </Field>
          ) : (
            <>
              {SCQA_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} id={f.key} error={errors[f.key]} hint={f.hint}>
                  <textarea id={f.key} className={TEXTAREA} value={v[f.key]} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => set(f.key, e.target.value)} />
                </Field>
              ))}
              <h3 className="text-sm font-bold">Pyramid Principle</h3>
              <Field label="Jawaban utama" id="pyramidAnswer" error={errors.pyramidAnswer}>
                <textarea id="pyramidAnswer" className={TEXTAREA} value={v.pyramidAnswer} aria-invalid={errors.pyramidAnswer ? true : undefined} onChange={(e) => set("pyramidAnswer", e.target.value)} />
              </Field>
              <Field label="Alasan" id="reasons" error={errors.reasons} hint="Satu baris per alasan.">
                <textarea id="reasons" className={TEXTAREA} value={v.reasons} aria-invalid={errors.reasons ? true : undefined} onChange={(e) => set("reasons", e.target.value)} />
              </Field>
              <Field label="Bukti" id="proofs" error={errors.proofs} hint="Satu baris per bukti (data, angka, hasil uji).">
                <textarea id="proofs" className={TEXTAREA} value={v.proofs} aria-invalid={errors.proofs ? true : undefined} onChange={(e) => set("proofs", e.target.value)} />
              </Field>
            </>
          )}
          <FormError message={formError} />
          <div>
            <SubmitButton label="Kirim Brainstorm SCQA" block={false} />
          </div>
        </form>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 5 ACC atasan + PIC PM, then PIC BD fills Identitas Proyek
// ---------------------------------------------------------------------------
/** Rows of ref-riski/form-identitas-proyek.png (PIC proyek and Jenis proyek are rendered as pickers). */
const IDENTITAS_TEXT_FIELDS: { key: "name" | "goal" | "proposer" | "divisions" | "estimate" | "budget" | "tools"; label: string; multiline?: boolean; placeholder?: string }[] = [
  { key: "name", label: "Nama proyek" },
  { key: "goal", label: "Product goal", multiline: true },
  { key: "proposer", label: "Pengusul" },
  { key: "divisions", label: "Divisi yang terlibat", placeholder: "Contoh: R&D, Ads, Client Service" },
  { key: "estimate", label: "Estimasi Waktu", placeholder: "Contoh: 8 minggu" },
  { key: "budget", label: "Kebutuhan Anggaran", placeholder: "Contoh: Rp15.000.000" },
  { key: "tools", label: "Alat/Perlengkapan", multiline: true },
];
const TYPES = Object.entries(PROJECT_TYPE_LABELS) as [ProjectType, string][];

/** One labelled row like the ref table: shaded label cell left, input right; stacks under 640px. */
function IdRow({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-1 border-b border-border last:border-b-0 sm:grid-cols-[13rem_1fr]">
      <label htmlFor={id} className="bg-muted px-3 py-2 text-sm font-bold sm:py-3">
        {label}
      </label>
      <div className="flex min-w-0 flex-col gap-1 px-3 py-2">
        {children}
        {error ? (
          <p className="text-xs text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function StepIdentitas({ db, project: p, actor }: { db: Db; project: Project; actor: Actor }) {
  return p.pmAcc ? <IdentitasForm db={db} project={p} actor={actor} /> : <AccPm db={db} project={p} actor={actor} />;
}

function AccPm({ db, project: p, actor }: { db: Db; project: Project; actor: Actor }) {
  const { errors, formError, run, clear } = useRun();
  const [pmId, setPmId] = useState("");
  const [reason, setReason] = useState("");
  const pms = db.members.filter((m) => m.roles.includes("pm"));
  const b = p.brainstorm;
  return (
    <section className="ocard flex min-w-0 flex-col gap-4" aria-label="Langkah 5 ACC atasan dan PIC PM">
      <StepHead n={5} title="ACC atasan + PIC PM">Atasan meninjau hasil Brainstorm SCQA, ACC ke tahap berikutnya, dan memilih PIC PM. Setelah itu PIC BD mengisi Identitas Proyek.</StepHead>
      {b ? <BrainstormSummary b={b} db={db} /> : null}
      {!can(actor, [APPROVER_ROLE]) ? (
        <Waiting role={APPROVER_ROLE} what="ACC dan memilih PIC PM" />
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          <Field label="PIC PM" id="pmId" error={errors.pmId}>
            <select id="pmId" className="field-input" value={pmId} aria-invalid={errors.pmId ? true : undefined} onChange={(e) => { setPmId(e.target.value); clear("pmId"); }}>
              <option value="">Pilih PIC PM</option>
              {pms.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Alasan (wajib kalau tolak)" id="reason" error={errors.reason}>
            <input id="reason" type="text" className="field-input" value={reason} onChange={(e) => { setReason(e.target.value); clear("reason"); }} />
          </Field>
          <FormError message={formError} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-yellow" onClick={() => run((d, a, now) => approveWithPm(d, a, p.id, "acc", pmId, reason, now))}>
              ACC + tetapkan PIC PM
            </button>
            <button type="button" className="chip text-danger" onClick={() => run((d, a, now) => approveWithPm(d, a, p.id, "tolak", "", reason, now))}>
              Tolak
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function IdentitasForm({ db, project: p, actor }: { db: Db; project: Project; actor: Actor }) {
  const { errors, formError, run, clear } = useRun();
  const [v, setV] = useState<IdentitasInput>({
    name: "",
    type: "",
    goal: "",
    picId: p.pmId ?? "",
    proposer: p.idea.proposer,
    divisions: p.idea.division,
    estimate: "",
    budget: "",
    tools: "",
    workflow: ["", "", ""],
  });
  const set = <K extends keyof IdentitasInput>(k: K, val: IdentitasInput[K]) => {
    setV((x) => ({ ...x, [k]: val }));
    clear(k);
  };
  const setStep = (i: number, val: string) => set("workflow", v.workflow.map((s, j) => (j === i ? val : s)));
  const allowed = can(actor, [IDENTITAS_ROLE]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run((d, a, now) => submitIdentitas(d, a, p.id, v, now));
  };
  return (
    <section className="ocard flex min-w-0 flex-col gap-4" aria-label="Langkah 5 Identitas Proyek">
      <StepHead n={5} title="Identitas Proyek">
        Sudah di-ACC atasan. PIC PM: {memberName(db, p.pmId)}. PIC BD mengisi identitas proyek dan alur kerja besar.
      </StepHead>
      <DownloadLink href={TEMPLATE_IDENTITAS_URL} label="Unduh template Identitas Proyek (.docx)" />
      {!allowed ? (
        <Waiting role={IDENTITAS_ROLE} what="mengisi Identitas Proyek" />
      ) : (
        <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4">
          <h3 className="text-base font-bold">1. Identitas Proyek</h3>
          <div className="min-w-0 overflow-hidden rounded-xl border border-border">
            {IDENTITAS_TEXT_FIELDS.slice(0, 1).map((f) => (
              <IdRow key={f.key} id={f.key} label={f.label} error={errors[f.key]}>
                <input id={f.key} type="text" className="field-input" value={v[f.key]} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => set(f.key, e.target.value)} />
              </IdRow>
            ))}
            <div className="grid min-w-0 grid-cols-1 border-b border-border sm:grid-cols-[13rem_1fr]">
              <span id="type-label" className="bg-muted px-3 py-2 text-sm font-bold sm:py-3">
                Jenis proyek
              </span>
              <div className="flex min-w-0 flex-col gap-1 px-3 py-2">
                <div id="type" tabIndex={-1} role="radiogroup" aria-labelledby="type-label" className="flex flex-wrap gap-x-4 gap-y-1">
                  {TYPES.map(([key, label]) => (
                    <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                      <input type="radio" name="jenis" className="h-5 w-5" checked={v.type === key} onChange={() => set("type", key)} />
                      {label}
                    </label>
                  ))}
                </div>
                {errors.type ? <p className="text-xs text-danger" role="alert">{errors.type}</p> : null}
              </div>
            </div>
            {IDENTITAS_TEXT_FIELDS.slice(1, 2).map((f) => (
              <IdRow key={f.key} id={f.key} label={f.label} error={errors[f.key]}>
                <textarea id={f.key} className={TEXTAREA} value={v[f.key]} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => set(f.key, e.target.value)} />
              </IdRow>
            ))}
            <IdRow id="picId" label="PIC proyek" error={errors.picId}>
              <select id="picId" className="field-input" value={v.picId} onChange={(e) => set("picId", e.target.value)}>
                <option value="">Pilih PIC proyek</option>
                {db.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </IdRow>
            {IDENTITAS_TEXT_FIELDS.slice(2).map((f) => (
              <IdRow key={f.key} id={f.key} label={f.label} error={errors[f.key]}>
                {f.multiline ? (
                  <textarea id={f.key} className={TEXTAREA} value={v[f.key]} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => set(f.key, e.target.value)} />
                ) : (
                  <input id={f.key} type="text" className="field-input" placeholder={f.placeholder} value={v[f.key]} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => set(f.key, e.target.value)} />
                )}
              </IdRow>
            ))}
          </div>

          <h3 className="text-base font-bold">2. Alur kerja besar</h3>
          <p className="-mt-2 text-sm text-muted-foreground">Langkah besar dari awal sampai akhir, urut.</p>
          <ol id="workflow" tabIndex={-1} className="flex min-w-0 flex-col gap-2">
            {v.workflow.map((s, i) => (
              <li key={i} className="flex min-w-0 items-center gap-2">
                <span className="w-6 shrink-0 text-right text-sm font-bold tabular-nums">{i + 1}.</span>
                <input
                  type="text"
                  aria-label={`Langkah ${i + 1}`}
                  className="field-input min-w-0 flex-1"
                  value={s}
                  onChange={(e) => setStep(i, e.target.value)}
                />
                <button type="button" className="chip shrink-0" aria-label={`Hapus langkah ${i + 1}`} disabled={v.workflow.length <= 1} onClick={() => set("workflow", v.workflow.filter((_, j) => j !== i))}>
                  Hapus
                </button>
              </li>
            ))}
          </ol>
          {errors.workflow ? <p className="text-xs text-danger" role="alert">{errors.workflow}</p> : null}
          <div>
            <button type="button" className="chip" disabled={v.workflow.length >= LIMITS.workflowRows} onClick={() => set("workflow", [...v.workflow, ""])}>
              + Tambah langkah
            </button>
          </div>
          <FormError message={formError} />
          <div>
            <SubmitButton label="Simpan Identitas Proyek" block={false} />
          </div>
        </form>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 6 Perencanaan (task list) — also shown read/write in 7
// ---------------------------------------------------------------------------
export function TaskList({ db, project: p, actor, step }: { db: Db; project: Project; actor: Actor; step: 6 | 7 }) {
  const { errors, formError, run, clear } = useRun();
  const [title, setTitle] = useState("");
  const [picId, setPicId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const isPm = can(actor, [TASK_ROLE]);
  const canStatus = can(actor, ["pm", "anggota"]);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (run((d, a, now) => addTask(d, a, p.id, { title, picId, dueDate }, now))) {
      setTitle("");
      setDueDate("");
    }
  };
  const done = p.tasks.filter((t) => t.status === "selesai").length;
  return (
    <section className="ocard flex min-w-0 flex-col gap-4" aria-label="Daftar tugas">
      {step === 6 ? (
        <StepHead n={6} title="Perencanaan">PIC PM memecah proyek jadi tugas kecil. Setelah ada tugas, mulai pelaksanaan.</StepHead>
      ) : (
        <h2 className="text-base font-bold">Tugas ({done}/{p.tasks.length} selesai)</h2>
      )}
      {p.tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada tugas.</p>
      ) : (
        <ul className="flex min-w-0 flex-col gap-2">
          {p.tasks.map((t) => (
            <li key={t.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className={`break-words text-sm font-semibold [overflow-wrap:anywhere] ${t.status === "selesai" ? "text-muted-foreground line-through" : ""}`}>{t.title}</span>
                <span className="text-xs text-muted-foreground">
                  PIC {memberName(db, t.picId)} · target {formatDate(t.dueDate)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <select
                  aria-label={`Status ${t.title}`}
                  className="field-input !h-11 !w-auto !text-sm"
                  value={t.status}
                  disabled={!canStatus}
                  onChange={(e) => run((d, a, now) => setTaskStatus(d, a, p.id, t.id, e.target.value as TaskStatus, now))}
                >
                  {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {TASK_STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
                {isPm ? (
                  <button type="button" className="chip text-danger" aria-label={`Hapus tugas ${t.title}`} onClick={() => run((d, a, now) => removeTask(d, a, p.id, t.id, now))}>
                    Hapus
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {isPm ? (
        <form noValidate onSubmit={add} className="grid min-w-0 grid-cols-1 gap-3 border-t border-border pt-4 md:grid-cols-[1fr_12rem_11rem_auto] md:items-end">
          <Field label="Judul tugas" id="title" error={errors.title}>
            <input id="title" type="text" className="field-input" value={title} aria-invalid={errors.title ? true : undefined} onChange={(e) => { setTitle(e.target.value); clear("title"); }} />
          </Field>
          <Field label="PIC" id="picId" error={errors.picId}>
            <select id="picId" className="field-input" value={picId} onChange={(e) => { setPicId(e.target.value); clear("picId"); }}>
              <option value="">Pilih PIC</option>
              {db.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Target tanggal" id="dueDate" error={errors.dueDate}>
            <input id="dueDate" type="date" className="field-input" value={dueDate} onChange={(e) => { setDueDate(e.target.value); clear("dueDate"); }} />
          </Field>
          <button type="submit" className="chip h-12 justify-center">
            + Tambah tugas
          </button>
        </form>
      ) : step === 6 ? (
        <Waiting role={TASK_ROLE} what="menyusun tugas" />
      ) : null}
      <FormError message={formError} />
      {step === 6 && isPm ? (
        <div className="border-t border-border pt-4">
          <button type="button" className="btn-yellow disabled:cursor-not-allowed disabled:!opacity-50" disabled={p.tasks.length === 0} onClick={() => run((d, a, now) => startPelaksanaan(d, a, p.id, now))}>
            Mulai pelaksanaan
          </button>
          {p.tasks.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">Tambahkan minimal satu tugas dulu.</p> : null}
        </div>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Read-only summaries (history)
// ---------------------------------------------------------------------------
export function BrainstormSummary({ b, db }: { b: NonNullable<Project["brainstorm"]>; db: Db }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted p-3 text-sm">
      <p className="text-xs font-bold text-muted-foreground">
        Brainstorm SCQA · {b.mode === "upload" ? "file diunggah" : "diisi di web"} · {memberName(db, b.byId)} · {formatDateTime(b.at)}
      </p>
      {b.mode === "upload" ? (
        <p className="break-all">File: {b.fileName}</p>
      ) : (
        <>
          <dl className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-2">
            {SCQA_FIELDS.map((f) => (
              <div key={f.key} className="min-w-0">
                <dt className="text-xs font-bold">{f.label}</dt>
                <dd className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{b[f.key]}</dd>
              </div>
            ))}
          </dl>
          <div className="min-w-0">
            <p className="text-xs font-bold">Pyramid: {b.pyramid.answer}</p>
            <p className="text-xs">Alasan: {b.pyramid.reasons.join("; ")}</p>
            <p className="text-xs">Bukti: {b.pyramid.proofs.join("; ")}</p>
          </div>
        </>
      )}
    </div>
  );
}

export function IdentitasSummary({ i, db }: { i: NonNullable<Project["identitas"]>; db: Db }) {
  const rows: [string, string][] = [
    ["Nama proyek", i.name],
    ["Jenis proyek", PROJECT_TYPE_LABELS[i.type]],
    ["Product goal", i.goal],
    ["PIC proyek", memberName(db, i.picId)],
    ["Pengusul", i.proposer],
    ["Divisi yang terlibat", i.divisions],
    ["Estimasi Waktu", i.estimate],
    ["Kebutuhan Anggaran", i.budget],
    ["Alat/Perlengkapan", i.tools],
  ];
  return (
    <div className="flex min-w-0 flex-col gap-2 text-sm">
      <div className="min-w-0 overflow-hidden rounded-xl border border-border">
        {rows.map(([k, val]) => (
          <div key={k} className="grid min-w-0 grid-cols-1 border-b border-border last:border-b-0 sm:grid-cols-[13rem_1fr]">
            <span className="bg-muted px-3 py-2 font-bold">{k}</span>
            <span className="min-w-0 whitespace-pre-wrap break-words px-3 py-2 [overflow-wrap:anywhere]">{val}</span>
          </div>
        ))}
      </div>
      <p className="text-xs font-bold">Alur kerja besar</p>
      <ol className="list-decimal pl-5">
        {i.workflow.map((s, idx) => (
          <li key={idx} className="break-words">{s}</li>
        ))}
      </ol>
    </div>
  );
}

