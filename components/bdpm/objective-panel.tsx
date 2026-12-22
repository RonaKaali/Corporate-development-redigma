"use client";

import { useState, type FormEvent } from "react";
import { Field, FormError } from "@/components/bdpm/common";
import { ReadList } from "@/components/bdpm/quick-form";
import { getBdpmApi } from "@/lib/bdpm/source";
import { isOk } from "@/lib/bdpm/api";
import { errorMessage } from "@/lib/bdpm/messages";
import { PRIORITY_LABELS, PROJECT_KIND_LABELS } from "@/lib/bdpm/labels";
import { formatTanggalId, picLabel, progressValue } from "@/lib/bdpm/tracker";
import type { IdeaDetail, ProjectKind, ProjectPriority } from "@/lib/bdpm/types";

/**
 * Panel objective proyek (transkrip): jenis, tanggal, progress, prioritas,
 * hold, divisi terlibat, user penerima, PIC. Di mode demo tersimpan lokal;
 * di mode asli server boleh menolak field baru — error ditampilkan apa adanya.
 */
export function ObjectivePanel({ idea, onSaved }: { idea: IdeaDetail; onSaved: () => void }) {
  const api = getBdpmApi();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picName, setPicName] = useState(idea.picName ?? "");
  const [projectKind, setProjectKind] = useState<ProjectKind | "">(idea.projectKind ?? "");
  const [startsOn, setStartsOn] = useState(idea.startsOn ?? "");
  const [targetOn, setTargetOn] = useState(idea.targetOn ?? "");
  const [progress, setProgress] = useState(idea.progressPct == null ? "" : String(idea.progressPct));
  const [priority, setPriority] = useState<ProjectPriority | "">(idea.priority ?? "");
  const [onHold, setOnHold] = useState(idea.onHold ?? false);
  const [divisions, setDivisions] = useState((idea.involvedDivisions ?? []).join(", "));
  const [recipientUser, setRecipientUser] = useState(idea.recipientUser ?? "");

  const progressNow = progressValue(idea);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.updateIdea(idea.id, {
        picName: picName.trim() || null,
        projectKind: projectKind || null,
        startsOn: startsOn || null,
        targetOn: targetOn || null,
        progressPct: progress.trim() === "" ? null : Number(progress),
        priority: priority || null,
        onHold,
        involvedDivisions: divisions.split(",").map((d) => d.trim()).filter(Boolean),
        recipientUser: recipientUser.trim() || null,
      });
      if (isOk(res)) {
        setEditing(false);
        onSaved();
      } else {
        setError(
          `Belum tersimpan: ${errorMessage(res)} Field objective ini mungkin belum didukung database asli.`,
        );
      }
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ocard" aria-labelledby="objective-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="objective-heading" className="text-sm font-bold">Objective proyek</h2>
        {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
      </div>

      {!editing ? (
        <>
          <div className="mt-3">
            <ReadList
              items={[
                ["PIC", picLabel(idea)],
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
          <button type="button" className="chip mt-3" onClick={() => setEditing(true)}>
            Ubah objective
          </button>
        </>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-3 flex min-w-0 flex-col gap-3">
          <FormError message={error} />
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <Field label="PIC" id="obj-pic">
              <input id="obj-pic" className="field-input" value={picName} onChange={(e) => setPicName(e.target.value)} placeholder="cth. Mojo" />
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
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={onHold} onChange={(e) => setOnHold(e.target.checked)} />
            Hold / dibukukan (keputusan harus terkomunikasi di weekly)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-yellow" disabled={busy}>
              {busy ? "Menyimpan..." : "Simpan objective"}
            </button>
            <button type="button" className="link text-sm" onClick={() => setEditing(false)}>
              Batal
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
