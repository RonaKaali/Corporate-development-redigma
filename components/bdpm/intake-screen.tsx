"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BdpmPage, Field, FormError } from "@/components/bdpm/common";
import { getBdpmApi } from "@/lib/bdpm/source";
import { errorMessage, issueMessage, readErrorMessage } from "@/lib/bdpm/messages";
import { isOk } from "@/lib/bdpm/api";
import type { Member, ProjectKind, ProjectPriority, ProjectWorkplan } from "@/lib/bdpm/types";
import { emptyWorkplan } from "@/lib/bdpm/workplan";
import { PRIORITY_LABELS, PROJECT_KIND_LABELS } from "@/lib/bdpm/labels";


/**
 * Form ide baru. `parentId` diisi bila ide ini permintaan fitur dari proyek lain
 * (satu proyek = satu objektif; fitur tambahan jadi ide/proyek baru).
 */
export function IntakeScreen({ parentId = null }: { parentId?: string | null } = {}) {
  const router = useRouter();
  const api = getBdpmApi();
  const [ideaSource, setIdeaSource] = useState("");
  const [ideaReceivedBy, setIdeaReceivedBy] = useState("");
  const [parentTitle, setParentTitle] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [atasanId, setAtasanId] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [org, setOrg] = useState("");
  const [notes, setNotes] = useState("");
  const [picName, setPicName] = useState("");
  const [projectKind, setProjectKind] = useState<ProjectKind | "">("");
  const [targetOn, setTargetOn] = useState("");
  const [priority, setPriority] = useState<ProjectPriority | "">("");
  const [divisions, setDivisions] = useState("");
  const [recipientUser, setRecipientUser] = useState("");

  const [atasans, setAtasans] = useState<Member[]>([]);
  const [loadingAtasans, setLoadingAtasans] = useState(true);
  const [atasanError, setAtasanError] = useState(false);
  const [atasanErrorText, setAtasanErrorText] = useState<string | null>(null);
  /** Server hanya menerima ide baru dari peran BD. null = belum diketahui. */
  const [canPropose, setCanPropose] = useState<boolean | null>(null);
  const [actorIsAtasan, setActorIsAtasan] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!parentId) return;
    let alive = true;
    api.getIdea(parentId).then((res) => {
      if (!alive || !isOk(res)) return;
      setParentTitle(res.idea.title);
      setSummary((prev) => prev || `Permintaan fitur baru dari proyek "${res.idea.title}": `);
    }).catch(() => {});
    return () => { alive = false; };
  }, [api, parentId]);

  useEffect(() => {
    let isMounted = true;
    const loadData = async () => {
      try {
        const [meRes, membersRes] = await Promise.all([
          api.me(),
          api.members("atasan"),
        ]);

        if (!isMounted) return;

        let isAtasan = false;
        let actorMember: Member | null = null;

        if (isOk(meRes) && meRes.actor) {
          const roles = meRes.actor.roles || [];
          setCanPropose(roles.includes("bd"));
          if (roles.includes("atasan")) {
            isAtasan = true;
            actorMember = {
              userId: meRes.actor.userId,
              email: meRes.actor.email,
              displayName: meRes.actor.displayName,
              roles: meRes.actor.roles,
            };
          }
        }
        setActorIsAtasan(isAtasan);

        if (isOk(membersRes)) {
          const filtered = membersRes.members.filter((m) => m.roles && m.roles.includes("atasan"));
          let finalAtasans = filtered;

          if (actorMember) {
            const exists = filtered.some((m) => m.userId === actorMember?.userId);
            if (!exists) {
              finalAtasans = [actorMember, ...filtered];
            } else {
              finalAtasans = [
                actorMember,
                ...filtered.filter((m) => m.userId !== actorMember?.userId),
              ];
            }
          }

          setAtasans(finalAtasans);
          if (finalAtasans.length > 0) {
            setAtasanId(finalAtasans[0].userId);
          }
          setLoadingAtasans(false);
        } else {
          if (actorMember) {
            setAtasans([actorMember]);
            setAtasanId(actorMember.userId);
            setLoadingAtasans(false);
          } else {
            setAtasanErrorText(readErrorMessage(membersRes));
            setAtasanError(true);
            setLoadingAtasans(false);
          }
        }
      } catch {
        if (!isMounted) return;
        setAtasanError(true);
        setLoadingAtasans(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [api]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Judul wajib diisi";
    if (!summary.trim()) errs.summary = "Ringkasan wajib diisi";
    if (!atasanId && !actorIsAtasan) errs.atasan = "Atasan wajib dipilih";
    if (!name.trim()) errs.name = "Nama pengusul wajib diisi";
    if (!contact.trim()) errs.contact = "Kontak pengusul wajib diisi";

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setGeneralError(null);
      return;
    }

    setFieldErrors({});
    setGeneralError(null);
    setBusy(true);

    try {
      const payload: {
        title: string;
        summary: string;
        atasanId?: string;
        picName?: string | null;
        projectKind?: ProjectKind | null;
        targetOn?: string | null;
        priority?: ProjectPriority | null;
        involvedDivisions?: string[];
        recipientUser?: string | null;
        workplan?: ProjectWorkplan;
        proposer: {
          name: string;
          contact: string;
          organization?: string;
          notes?: string;
        };
      } = {
        title: title.trim(),
        summary: summary.trim(),
        proposer: {
          name: name.trim(),
          contact: contact.trim(),
          organization: org.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      };

      if (atasanId) {
        payload.atasanId = atasanId;
      }
      // Objective opsional: hanya dikirim bila diisi, agar alur lama tidak berubah.
      if (picName.trim()) payload.picName = picName.trim();
      if (projectKind) payload.projectKind = projectKind;
      if (targetOn) payload.targetOn = targetOn;
      if (priority) payload.priority = priority;
      const divisionList = divisions.split(",").map((d) => d.trim()).filter(Boolean);
      if (divisionList.length > 0) payload.involvedDivisions = divisionList;
      if (recipientUser.trim()) payload.recipientUser = recipientUser.trim();
      // Rencana kerja hanya dikirim bila ada isinya, agar alur lama (API asli) tidak berubah.
      if (ideaSource.trim() || ideaReceivedBy.trim() || parentId) {
        payload.workplan = {
          ...emptyWorkplan(),
          ideaSource: ideaSource.trim(),
          ideaReceivedBy: ideaReceivedBy.trim(),
          parentIdeaId: parentId ?? null,
        };
      }

      const res = await api.createIdea(payload);

      if (isOk(res)) {
        router.push(`/bdpm/proyek/${res.idea.id}`);
      } else {
        const err = res;
        if (err.status === "invalid" && err.issues) {
          const mapped: Record<string, string> = {};
          for (const issue of err.issues) {
            const p = issue?.path ?? "";
            if (p.includes("title")) mapped.title = issue.message;
            else if (p.includes("summary")) mapped.summary = issue.message;
            else if (p.includes("atasan")) mapped.atasan = issueMessage(issue);
            else if (p.includes("proposer.name") || p === "name") mapped.name = issue.message;
            else if (p.includes("proposer.contact") || p === "contact") mapped.contact = issue.message;
          }
          if (Object.keys(mapped).length > 0) {
            setFieldErrors(mapped);
          } else {
            setGeneralError(errorMessage(err));
          }
        } else {
          setGeneralError(errorMessage(err));
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan";
      setGeneralError(message);
    } finally {
      setBusy(false);
    }
  };

  if (canPropose === false) {
    return (
      <BdpmPage title="Ide baru" back={{ href: "/bdpm", label: "Kembali ke dasbor" }}>
        <section className="ocard">
          <h2 className="text-base font-bold">Ide baru dicatat oleh BD</h2>
          <p className="text-sm text-muted-foreground">
            Akunmu belum punya peran BD, jadi formulir ini tidak bisa disimpan. Sampaikan idenya ke BD, atau minta admin
            menambahkan peran BD ke akunmu.
          </p>
        </section>
      </BdpmPage>
    );
  }

  return (
    <BdpmPage title="Ide baru" back={{ href: "/bdpm", label: "Kembali ke dasbor" }}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 ocard min-w-0">
        <FormError message={generalError} />

        {parentId ? (
          <p className="text-sm">
            Ide turunan dari proyek <span className="font-semibold">{parentTitle ?? parentId}</span>. Fitur tambahan dicatat
            sebagai ide baru agar proyek asal tetap satu objektif.
          </p>
        ) : null}

        <Field label="Judul ide" id="title" error={fieldErrors.title ?? null}>
          <input
            id="title"
            type="text"
            className="field-input"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="cth. Otomasi Laporan Keuangan Desa"
          />
        </Field>

        <Field label="Ringkasan" id="summary" error={fieldErrors.summary ?? null}>
          <textarea
            id="summary"
            className="field-input min-h-[100px]"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Jelaskan gagasan atau masalah yang ingin diselesaikan..."
          />
        </Field>

        <Field
          label="Atasan"
          id="atasan"
          error={fieldErrors.atasan ?? null}
          hint={atasanError ? (atasanErrorText ?? "Daftar atasan gagal dimuat.") : undefined}
        >
          <select
            id="atasan"
            className="field-input"
            value={atasanId}
            onChange={(e) => setAtasanId(e.target.value)}
            disabled={loadingAtasans || atasanError}
          >
            {loadingAtasans || atasanError ? (
              <option value="">Memuat...</option>
            ) : (
              atasans.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.displayName}
                </option>
              ))
            )}
          </select>
        </Field>

        <div className="border-t border-border pt-4 flex flex-col gap-3 min-w-0">
          <h2 className="text-sm font-bold">Pengusul</h2>

          <Field label="Nama" id="proposer-name" error={fieldErrors.name ?? null}>
            <input
              id="proposer-name"
              type="text"
              className="field-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap pengusul"
            />
          </Field>

          <Field label="Kontak (Email / WA)" id="proposer-contact" error={fieldErrors.contact ?? null}>
            <input
              id="proposer-contact"
              type="text"
              className="field-input"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="0812... atau email@domain.com"
            />
          </Field>

          <Field label="Organisasi (Opsional)" id="proposer-org">
            <input
              id="proposer-org"
              type="text"
              className="field-input"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              placeholder="Instansi / Komunitas / UMKM"
            />
          </Field>

          <Field label="Catatan (Opsional)" id="proposer-notes">
            <textarea
              id="proposer-notes"
              className="field-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan tambahan tentang pengusul..."
            />
          </Field>
        </div>

        <div className="border-t border-border pt-4 flex flex-col gap-3 min-w-0">
          <h2 className="text-sm font-bold">Asal ide (opsional)</h2>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <Field label="Sumber ide (siapa / dari mana)" id="intake-source">
              <input id="intake-source" className="field-input" value={ideaSource} onChange={(e) => setIdeaSource(e.target.value)} placeholder="cth. Obrolan ADV saat meeting" />
            </Field>
            <Field label="Penerima ide di tim" id="intake-receiver">
              <input id="intake-receiver" className="field-input" value={ideaReceivedBy} onChange={(e) => setIdeaReceivedBy(e.target.value)} placeholder="cth. Hilal" />
            </Field>
          </div>
        </div>

        <div className="border-t border-border pt-4 flex flex-col gap-3 min-w-0">
          <h2 className="text-sm font-bold">Objective proyek (opsional)</h2>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <Field label="PIC" id="intake-pic">
              <input id="intake-pic" className="field-input" value={picName} onChange={(e) => setPicName(e.target.value)} placeholder="cth. Mojo" />
            </Field>
            <Field label="Jenis proyek" id="intake-kind">
              <select id="intake-kind" className="field-input" value={projectKind} onChange={(e) => setProjectKind(e.target.value as ProjectKind | "")}>
                <option value="">Belum ditentukan</option>
                {Object.entries(PROJECT_KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </Field>
            <Field label="Tanggal target" id="intake-target">
              <input id="intake-target" type="date" className="field-input" value={targetOn} onChange={(e) => setTargetOn(e.target.value)} />
            </Field>
            <Field label="Prioritas" id="intake-priority">
              <select id="intake-priority" className="field-input" value={priority} onChange={(e) => setPriority(e.target.value as ProjectPriority | "")}>
                <option value="">Belum ditentukan</option>
                {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </Field>
            <Field label="Divisi terlibat (pisah koma)" id="intake-divisions">
              <input id="intake-divisions" className="field-input" value={divisions} onChange={(e) => setDivisions(e.target.value)} placeholder="cth. Corporate Development, Advertiser" />
            </Field>
            <Field label="User penerima" id="intake-recipient">
              <input id="intake-recipient" className="field-input" value={recipientUser} onChange={(e) => setRecipientUser(e.target.value)} placeholder="cth. Tim sales" />
            </Field>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="btn-yellow btn-block mt-2 flex items-center justify-center gap-2"
        >
          {busy && <span className="spinner" />}
          {busy ? "Menyimpan..." : "Simpan ide"}
        </button>
      </form>
    </BdpmPage>
  );
}
