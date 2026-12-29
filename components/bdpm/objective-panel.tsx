"use client";

import { useState, type FormEvent } from "react";
import { Field, FormError, memberName } from "@/components/bdpm/common";
import { ReadList } from "@/components/bdpm/quick-form";
import { getBdpmApi } from "@/lib/bdpm/source";
import { isOk } from "@/lib/bdpm/api";
import { errorMessage } from "@/lib/bdpm/messages";
import { changedFields, saveIdeaSafely } from "@/lib/bdpm/safe-save";
import { PRIORITY_LABELS, PROJECT_KIND_LABELS } from "@/lib/bdpm/labels";
import { formatTanggalId, picLabel, progressValue } from "@/lib/bdpm/tracker";
import type { IdeaDetail, Member, ProjectKind, ProjectPriority } from "@/lib/bdpm/types";

/**
 * Satu-satunya tempat mengubah data utama proyek (nama, ringkasan, PIC, PM, tanggal,
 * progress, prioritas, divisi, user penerima). Tombol Edit di atas halaman dan di daftar
 * proyek membuka form ini langsung.
 */
export function ObjectivePanel({
  idea,
  members,
  canEdit,
  editing,
  onEditingChange: setEditing,
  onSaved,
}: {
  idea: IdeaDetail;
  members: Member[];
  canEdit: boolean;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onSaved: () => void;
}) {
  const progressNow = progressValue(idea);

  return (
    <section className="ocard" aria-labelledby="objective-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="objective-heading" className="text-sm font-bold">Objective proyek</h2>
        {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
      </div>

      {!editing || !canEdit ? (
        <>
          <div className="mt-3">
            <ReadList
              items={[
                ["PIC", picLabel(idea)],
                ["PM di sistem", idea.pmId ? memberName(idea.pmId, members) : null],
                ["Jenis proyek", idea.projectKind ? PROJECT_KIND_LABELS[idea.projectKind] : null],
                ["Tanggal mulai", idea.startsOn ? formatTanggalId(idea.startsOn) : null],
                ["Tanggal target", idea.targetOn ? formatTanggalId(idea.targetOn) : null],
                ["Progress", progressNow == null ? null : `${progressNow}%`],
                ["Prioritas", idea.priority ? PRIORITY_LABELS[idea.priority] : null],
                ["Status hold", idea.onHold ? "Hold / dibukukan" : "Tidak hold"],
                ["Divisi terlibat", (idea.involvedDivisions ?? []).join(", ") || null],
                ["User penerima", idea.recipientUser],
              ]}
            />
          </div>
          {canEdit ? (
            <button type="button" className="chip mt-3" onClick={() => setEditing(true)}>
              Edit proyek
            </button>
          ) : null}
        </>
      ) : (
        <ObjectiveForm idea={idea} members={members} onClose={() => setEditing(false)} onSaved={onSaved} />
      )}
    </section>
  );
}

const objectiveForm = (idea: IdeaDetail) => ({
  title: idea.title,
  summary: idea.summary,
  pmId: idea.pmId,
  picName: idea.picName ?? null,
  projectKind: idea.projectKind ?? null,
  startsOn: idea.startsOn ?? null,
  targetOn: idea.targetOn ?? null,
  progressPct: idea.progressPct ?? null,
  priority: idea.priority ?? null,
  involvedDivisions: idea.involvedDivisions ?? [],
  recipientUser: idea.recipientUser ?? null,
});

/** Dipasang hanya saat mengedit, jadi Batal benar-benar membuang isian yang belum disimpan. */
function ObjectiveForm({ idea, members, onClose, onSaved }: { idea: IdeaDetail; members: Member[]; onClose: () => void; onSaved: () => void }) {
  const api = getBdpmApi();
  const [title, setTitle] = useState(idea.title);
  const [summary, setSummary] = useState(idea.summary);
  const [pmId, setPmId] = useState(idea.pmId ?? "");
  /** Data saat form dibuka, untuk tahu isian mana yang memang diubah di sini. */
  const [opened] = useState(idea);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picName, setPicName] = useState(idea.picName ?? "");
  const [projectKind, setProjectKind] = useState<ProjectKind | "">(idea.projectKind ?? "");
  const [startsOn, setStartsOn] = useState(idea.startsOn ?? "");
  const [targetOn, setTargetOn] = useState(idea.targetOn ?? "");
  const [progress, setProgress] = useState(idea.progressPct == null ? "" : String(idea.progressPct));
  const [priority, setPriority] = useState<ProjectPriority | "">(idea.priority ?? "");
  const [divisions, setDivisions] = useState((idea.involvedDivisions ?? []).join(", "));
  const [recipientUser, setRecipientUser] = useState(idea.recipientUser ?? "");

  const pmOptions = members.filter((m) => m.roles.includes("pm"));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Nama proyek wajib diisi.");
      return;
    }
    const pct = progress.trim() === "" ? null : Number(progress);
    if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) {
      setError("Progress harus angka 0 sampai 100.");
      return;
    }
    if (startsOn && targetOn && targetOn < startsOn) {
      setError("Tanggal target lebih awal dari tanggal mulai.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const edited = {
        title: title.trim(),
        summary: summary.trim(),
        pmId: pmId || null,
        picName: picName.trim() || null,
        projectKind: projectKind || null,
        startsOn: startsOn || null,
        targetOn: targetOn || null,
        progressPct: pct === null ? null : Math.round(pct),
        priority: priority || null,
        involvedDivisions: divisions.split(",").map((d) => d.trim()).filter(Boolean),
        recipientUser: recipientUser.trim() || null,
      };
      const res = await saveIdeaSafely(api, idea.id, (fresh) => changedFields(objectiveForm(opened), edited, objectiveForm(fresh)));
      if (isOk(res)) {
        onClose();
        onSaved();
      } else {
        setError(`Belum tersimpan: ${errorMessage(res)}`);
      }
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-3 flex min-w-0 flex-col gap-3">
      <FormError message={error} />
      <Field label="Nama proyek" id="obj-title">
        <input id="obj-title" className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Ringkasan" id="obj-summary">
        <textarea id="obj-summary" className="field-input" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </Field>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <Field label="PIC (nama, pisah & atau koma)" id="obj-pic">
          <input id="obj-pic" className="field-input" value={picName} onChange={(e) => setPicName(e.target.value)} placeholder="cth. Hilal & Mojo" />
        </Field>
        <Field label="PM di sistem" id="obj-pm">
          <select id="obj-pm" className="field-input" value={pmId} onChange={(e) => setPmId(e.target.value)}>
            <option value="">Belum ditunjuk</option>
            {pmOptions.map((m) => (
              <option key={m.userId} value={m.userId}>{m.displayName}</option>
            ))}
          </select>
        </Field>
        <Field label="Jenis proyek" id="obj-kind">
          <select id="obj-kind" className="field-input" value={projectKind} onChange={(e) => setProjectKind(e.target.value as ProjectKind | "")}>
            <option value="">Belum ditentukan</option>
            {Object.entries(PROJECT_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal mulai" id="obj-starts">
          <input id="obj-starts" type="date" className="field-input" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </Field>
        <Field label="Tanggal target" id="obj-target">
          <input id="obj-target" type="date" className="field-input" value={targetOn} onChange={(e) => setTargetOn(e.target.value)} />
        </Field>
        <Field label="Progress %" id="obj-progress">
          <input id="obj-progress" type="number" min={0} max={100} className="field-input" value={progress} onChange={(e) => setProgress(e.target.value)} placeholder="0–100" />
        </Field>
        <Field label="Prioritas" id="obj-priority">
          <select id="obj-priority" className="field-input" value={priority} onChange={(e) => setPriority(e.target.value as ProjectPriority | "")}>
            <option value="">Belum ditentukan</option>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <Field label="Divisi terlibat (pisah koma)" id="obj-divisions">
          <input id="obj-divisions" className="field-input" value={divisions} onChange={(e) => setDivisions(e.target.value)} placeholder="cth. Corporate Development, Advertiser" />
        </Field>
        <Field label="User penerima" id="obj-recipient">
          <input id="obj-recipient" className="field-input" value={recipientUser} onChange={(e) => setRecipientUser(e.target.value)} placeholder="cth. Tim sales" />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        Hold / dibukukan diatur di kartu &quot;Keputusan lanjut / hold&quot; (wajib dengan alasan).
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-yellow" disabled={busy}>
          {busy ? "Menyimpan..." : "Simpan perubahan"}
        </button>
        <button type="button" className="link text-sm" onClick={onClose} disabled={busy}>
          Batal
        </button>
      </div>
    </form>
  );
}
