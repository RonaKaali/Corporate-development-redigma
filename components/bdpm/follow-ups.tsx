"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Field, FormError, LoadView, useLoad, useSubmit } from "@/components/bdpm/common";
import { PicChips } from "@/components/bdpm/ui-bits";
import { getBdpmApi } from "@/lib/bdpm/source";
import { addDays } from "@/lib/bdpm/calendar";
import { dueText, openFollowUps, ownerName } from "@/lib/bdpm/my-work";
import { memberShortName } from "@/lib/bdpm/people";
import { projectHref } from "@/lib/bdpm/project-access";
import { formatTanggalId } from "@/lib/bdpm/tracker";
import { daysBetween, lastMeetingOnOrBefore, todayWib } from "@/lib/bdpm/workplan";
import type { Actor, FollowUp, IdeaSummary, Member } from "@/lib/bdpm/types";

/** Tindak lanjut rapat: tugas dengan nama, tenggat, dan status, muncul terus sampai selesai. */

const NOT_READY = "Tugas dari rapat belum aktif: tabelnya belum dibuat di database.";

export function FollowUpForm({
  members,
  ideas = [],
  ideaId = null,
  followUp,
  meetingOn,
  onDone,
  onCancel,
}: {
  members: readonly Member[];
  /** Pilihan proyek; kosong = proyek sudah tetap (`ideaId`). */
  ideas?: readonly IdeaSummary[];
  ideaId?: string | null;
  /** Diisi = mengubah tugas yang ada. */
  followUp?: FollowUp;
  meetingOn: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const api = getBdpmApi();
  const { busy, error, run, setError } = useSubmit();
  const [title, setTitle] = useState(followUp?.title ?? "");
  const [ownerId, setOwnerId] = useState(followUp?.ownerId ?? "");
  const [dueOn, setDueOn] = useState(followUp?.dueOn ?? addDays(meetingOn, 7));
  const [project, setProject] = useState(ideaId ?? "");
  const id = (name: string) => `tugas-${name}-${followUp?.id ?? ideaId ?? "umum"}`;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Tulis tugasnya dulu.");
    if (!ownerId) return setError("Pilih siapa yang mengerjakan.");
    if (!dueOn) return setError("Isi tenggatnya.");
    if (!followUp && dueOn < meetingOn) return setError("Tenggat tidak boleh sebelum tanggal rapat.");
    const fields = { title: title.trim(), ownerId, dueOn };
    if (followUp) void run(() => api.updateFollowUp(followUp.id, fields), onDone);
    else void run(() => api.addFollowUp({ ...fields, meetingOn, ideaId: project || null }), onDone);
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-slate-50 p-3" aria-label={followUp ? "Ubah tugas" : "Tambah tugas rapat"}>
      <FormError message={error} />
      <Field label="Tugas" id={id("judul")}>
        <input id={id("judul")} className="field-input" maxLength={500} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="cth. Kirim contoh video ke tim ads" autoFocus />
      </Field>
      <div className={`grid min-w-0 gap-2 ${ideas.length ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <Field label="Dikerjakan oleh" id={id("orang")}>
          <select id={id("orang")} className="field-input" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">Pilih orang</option>
            {members.map((m) => <option key={m.userId} value={m.userId}>{memberShortName(m)}</option>)}
          </select>
        </Field>
        <Field label="Tenggat" id={id("tenggat")}>
          <input id={id("tenggat")} type="date" className="field-input" min={followUp ? undefined : meetingOn} value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
        </Field>
        {ideas.length ? (
          <Field label="Proyek" id={id("proyek")}>
            <select id={id("proyek")} className="field-input" value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">Umum (bukan proyek)</option>
              {ideas.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
            </select>
          </Field>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-yellow" disabled={busy}>{busy ? "Menyimpan..." : followUp ? "Simpan perubahan" : "Simpan tugas"}</button>
        <button type="button" className="btn-line" disabled={busy} onClick={onCancel}>Batal</button>
      </div>
    </form>
  );
}

export function FollowUpRow({
  followUp,
  idea,
  actor,
  members,
  showOwner = true,
  onChanged,
}: {
  followUp: FollowUp;
  /** Diisi bila nama proyek perlu ditampilkan. */
  idea?: IdeaSummary | null;
  actor: Actor;
  members: readonly Member[];
  showOwner?: boolean;
  onChanged: () => void;
}) {
  const api = getBdpmApi();
  const { busy, error, run } = useSubmit();
  const [mode, setMode] = useState<"idle" | "edit" | "cancel">("idle");
  const today = todayWib();
  const done = followUp.status === "selesai";
  const manages = followUp.createdBy === actor.userId || actor.roles.includes("atasan");
  const late = !done && followUp.dueOn < today;
  const save = (status: FollowUp["status"]) => void run(() => api.updateFollowUp(followUp.id, { status }), onChanged);

  if (mode === "edit") {
    return (
      <li className="py-2">
        <FollowUpForm members={members} followUp={followUp} meetingOn={followUp.meetingOn} onCancel={() => setMode("idle")} onDone={() => { setMode("idle"); onChanged(); }} />
      </li>
    );
  }
  return (
    <li className="flex min-w-0 flex-col gap-1 py-2.5 text-sm">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className={`break-words font-semibold ${done ? "text-muted-foreground line-through" : "text-slate-900"}`}>{followUp.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {showOwner ? <PicChips value={ownerName(followUp.ownerId, members)} /> : null}
            {done ? (
              <span className="text-emerald-700">Selesai {formatTanggalId(followUp.doneOn)}</span>
            ) : (
              <span className={late ? "font-bold text-red-600" : ""}>Tenggat {dueText(followUp.dueOn, today)}</span>
            )}
            {idea ? <Link href={projectHref(idea.id)} className="link">{idea.title}</Link> : null}
            <span>Rapat {formatTanggalId(followUp.meetingOn)}</span>
          </p>
        </div>
        {mode === "cancel" ? (
          <span className="flex flex-wrap items-center gap-2 text-xs">
            Batalkan tugas ini?
            <button type="button" className="btn-danger is-solid" disabled={busy} onClick={() => save("batal")}>Ya, batalkan</button>
            <button type="button" className="btn-line" disabled={busy} onClick={() => setMode("idle")}>Tidak</button>
          </span>
        ) : (
          <span className="flex flex-wrap gap-1.5">
            {manages || followUp.ownerId === actor.userId ? (
              <button type="button" className={done ? "chip text-xs" : "btn-line"} disabled={busy} aria-label={`${done ? "Buka lagi" : "Tandai selesai"}: ${followUp.title}`} onClick={() => save(done ? "terbuka" : "selesai")}>
                {busy ? "Menyimpan..." : done ? "Buka lagi" : "✓ Selesai"}
              </button>
            ) : null}
            {manages && !done ? (
              <>
                <button type="button" className="chip text-xs" disabled={busy} aria-label={`Ubah: ${followUp.title}`} onClick={() => setMode("edit")}>Ubah</button>
                <button type="button" className="chip text-xs" disabled={busy} aria-label={`Batalkan: ${followUp.title}`} onClick={() => setMode("cancel")}>Batalkan</button>
              </>
            ) : null}
          </span>
        )}
      </div>
      <FormError message={error} />
    </li>
  );
}

/** Kartu daftar tugas rapat: semua proyek (Weekly) atau satu proyek (`only`). */
export function FollowUpCard({
  ready,
  followUps,
  ideas,
  only,
  actor,
  members,
  onChanged,
}: {
  ready: boolean;
  followUps: readonly FollowUp[];
  ideas: readonly IdeaSummary[];
  only?: IdeaSummary;
  actor: Actor;
  members: readonly Member[];
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const today = todayWib();
  const meetingOn = lastMeetingOnOrBefore(today);
  const mine = only ? followUps.filter((f) => f.ideaId === only.id) : followUps;
  const open = openFollowUps(mine, ideas);
  const done = mine.filter((f) => f.status === "selesai" && f.doneOn && daysBetween(f.doneOn, today) <= 14);
  const late = open.filter((f) => f.dueOn < today).length;
  const ideaOf = (f: FollowUp) => (only ? null : ideas.find((i) => i.id === f.ideaId));
  const canAdd = ready && actor.roles.length > 0 && (!only || only.status === "aktif");
  const rows = (list: FollowUp[]) => list.map((f) => <FollowUpRow key={f.id} followUp={f} idea={ideaOf(f)} actor={actor} members={members} onChanged={onChanged} />);

  return (
    <section className="ocard flex min-w-0 flex-col gap-2" aria-labelledby="tugas-rapat">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="tugas-rapat" className="flex flex-wrap items-center gap-2 text-base font-bold">
            Tugas dari rapat
            {open.length ? <span className="badge badge-netral">{open.length} terbuka</span> : null}
            {late ? <span className="badge badge-masalah">{late} lewat tenggat</span> : null}
          </h2>
          <p className="text-xs text-muted-foreground">Muncul di Tugasku orangnya dan ditagih tiap Kamis sampai selesai.</p>
        </div>
        {canAdd && !adding ? <button type="button" className="btn-yellow" onClick={() => setAdding(true)}>+ Tambah tugas</button> : null}
      </div>
      {!ready ? <p className="text-sm text-muted-foreground">{NOT_READY}</p> : null}
      {adding ? (
        <FollowUpForm
          members={members}
          ideas={only ? [] : ideas.filter((i) => i.status === "aktif")}
          ideaId={only?.id ?? null}
          meetingOn={meetingOn}
          onCancel={() => setAdding(false)}
          onDone={() => { setAdding(false); onChanged(); }}
        />
      ) : null}
      {ready && open.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada tugas terbuka.</p> : null}
      <ul className="flex flex-col divide-y divide-slate-100">{rows(open)}</ul>
      {done.length ? (
        <details>
          <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Selesai 2 minggu terakhir ({done.length})</summary>
          <ul className="flex flex-col divide-y divide-slate-100">{rows(done)}</ul>
        </details>
      ) : null}
    </section>
  );
}

/** Tugas rapat untuk satu proyek (tab Notulensi), dimuat sendiri. */
export function ProjectFollowUps({ idea, actor, members }: { idea: IdeaSummary; actor: Actor; members: readonly Member[] }) {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.listFollowUps(), `tugas-${idea.id}`);
  return (
    <LoadView state={state} reload={reload} skeletonRows={1}>
      {(data) => <FollowUpCard ready={data.ready} followUps={data.followUps} ideas={[idea]} only={idea} actor={actor} members={members} onChanged={reload} />}
    </LoadView>
  );
}
