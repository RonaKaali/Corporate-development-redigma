import type {
  ProjectWorkplan,
  WorkplanClarity,
  WorkplanDecision,
  WorkplanHandover,
  WorkplanMeeting,
  WorkplanPerson,
  WorkplanStep,
  WorkplanUpdate,
} from "./types";

/**
 * Logika rencana kerja proyek (transkrip Corporate Development 17 Des 2026):
 * kejelasan ide, satu objektif, orang per divisi, alur kerja berurutan,
 * update progres, keputusan hold, serah terima ke user / Data IT.
 * Semua fungsi murni (tanpa I/O) supaya mudah dites.
 */

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const dateOrNull = (v: unknown): string | null =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;

export function emptyClarity(): WorkplanClarity {
  return { objective: "", source: "", provenElsewhere: "", userNeed: "" };
}

export function emptyHandover(): WorkplanHandover {
  return { demoToUserOn: null, usedByUser: false, maintenanceToDataIt: false, notes: "" };
}

export function emptyWorkplan(): ProjectWorkplan {
  return {
    ideaSource: "",
    ideaReceivedBy: "",
    clarity: emptyClarity(),
    objectiveStatement: "",
    budgetRp: null,
    people: [],
    steps: [],
    updates: [],
    repoUrl: "",
    holdReason: "",
    holdDecidedBy: "",
    holdSince: null,
    parentIdeaId: null,
    handover: emptyHandover(),
    decisions: [],
    meetings: [],
  };
}

/** Rapikan workplan dari storage/API (boleh kosong/lama/rusak) jadi bentuk lengkap. */
export function normalizeWorkplan(raw: unknown): ProjectWorkplan {
  const base = emptyWorkplan();
  if (!raw || typeof raw !== "object") return base;
  const w = raw as Record<string, unknown>;
  const c = (w.clarity && typeof w.clarity === "object" ? w.clarity : {}) as Record<string, unknown>;
  const h = (w.handover && typeof w.handover === "object" ? w.handover : {}) as Record<string, unknown>;
  const budget = typeof w.budgetRp === "number" && Number.isFinite(w.budgetRp) && w.budgetRp >= 0 ? w.budgetRp : null;

  const people: WorkplanPerson[] = Array.isArray(w.people)
    ? w.people
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map((p) => ({ division: str(p.division).trim(), name: str(p.name).trim() }))
        .filter((p) => p.division || p.name)
    : [];

  const rawSteps: WorkplanStep[] = Array.isArray(w.steps)
    ? w.steps
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map((p, i) => ({
          id: str(p.id) || `langkah-${i + 1}`,
          title: str(p.title).trim(),
          done: p.done === true,
          doneOn: p.done === true ? dateOrNull(p.doneOn) : null,
        }))
        .filter((p) => p.title)
    : [];

  const updates: WorkplanUpdate[] = Array.isArray(w.updates)
    ? w.updates
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map((p, i) => ({
          id: str(p.id) || `update-${i + 1}`,
          on: dateOrNull(p.on) ?? "",
          note: str(p.note).trim(),
          by: str(p.by).trim(),
          ...(str(p.next).trim() ? { next: str(p.next).trim() } : {}),
          ...(str(p.blocker).trim() ? { blocker: str(p.blocker).trim() } : {}),
        }))
        .filter((p) => p.on && p.note)
    : [];

  const decisions: WorkplanDecision[] = Array.isArray(w.decisions)
    ? w.decisions
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map((p, i) => ({
          id: str(p.id) || `keputusan-${i + 1}`,
          on: dateOrNull(p.on) ?? "",
          decision: (p.decision === "hold" || p.decision === "stop" ? p.decision : "lanjut") as WorkplanDecision["decision"],
          note: str(p.note).trim(),
          by: str(p.by).trim(),
          ...(str(p.answers) ? { answers: str(p.answers) } : {}),
        }))
        .filter((p) => p.on)
    : [];

  const meetings: WorkplanMeeting[] = Array.isArray(w.meetings)
    ? w.meetings
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map((p, i) => ({
          id: str(p.id) || `meeting-${i + 1}`,
          on: dateOrNull(p.on) ?? "",
          title: str(p.title).trim(),
          participants: str(p.participants).trim(),
          notes: str(p.notes).trim(),
          followUp: str(p.followUp).trim(),
          nextOn: dateOrNull(p.nextOn),
          by: str(p.by).trim(),
        }))
        .filter((p) => p.on && (p.notes || p.followUp))
    : [];

  return {
    ideaSource: str(w.ideaSource),
    ideaReceivedBy: str(w.ideaReceivedBy),
    clarity: {
      objective: str(c.objective),
      source: str(c.source),
      provenElsewhere: str(c.provenElsewhere),
      userNeed: str(c.userNeed),
    },
    objectiveStatement: str(w.objectiveStatement),
    budgetRp: budget,
    people,
    steps: keepDonePrefix(rawSteps),
    updates,
    repoUrl: str(w.repoUrl).trim(),
    holdReason: str(w.holdReason),
    holdDecidedBy: str(w.holdDecidedBy),
    holdSince: dateOrNull(w.holdSince),
    parentIdeaId: str(w.parentIdeaId) || null,
    handover: {
      demoToUserOn: dateOrNull(h.demoToUserOn),
      usedByUser: h.usedByUser === true,
      maintenanceToDataIt: h.maintenanceToDataIt === true,
      notes: str(h.notes),
    },
    decisions,
    meetings,
  };
}

/** Langkah selesai harus berurutan dari depan; langkah selesai setelah langkah belum selesai dibatalkan. */
function keepDonePrefix(steps: WorkplanStep[]): WorkplanStep[] {
  let open = false;
  return steps.map((s) => {
    if (!s.done) {
      open = true;
      return s;
    }
    return open ? { ...s, done: false, doneOn: null } : s;
  });
}

// ---------------------------------------------------------------------------
// Alur kerja berurutan ("jangan lompat ke UI/UX sebelum duplikat video selesai")
// ---------------------------------------------------------------------------

export type StepState = "selesai" | "sekarang" | "terkunci";

/** Index langkah yang sedang dikerjakan; -1 bila semua selesai atau belum ada langkah. */
export function currentStepIndex(steps: readonly WorkplanStep[]): number {
  return steps.findIndex((s) => !s.done);
}

export function stepState(steps: readonly WorkplanStep[], index: number): StepState {
  if (steps[index]?.done) return "selesai";
  return index === currentStepIndex(steps) ? "sekarang" : "terkunci";
}

/** Index langkah selesai terakhir (yang boleh dibatalkan); -1 bila belum ada. */
export function lastDoneIndex(steps: readonly WorkplanStep[]): number {
  const current = currentStepIndex(steps);
  if (current === -1) return steps.length - 1;
  return current - 1;
}

/**
 * Centang/batal centang langkah. Hanya langkah "sekarang" yang boleh dicentang
 * dan hanya langkah selesai terakhir yang boleh dibatalkan. Selain itu null (terkunci).
 */
export function toggleStep(steps: readonly WorkplanStep[], index: number, today: string): WorkplanStep[] | null {
  if (index < 0 || index >= steps.length) return null;
  if (index === currentStepIndex(steps)) {
    return steps.map((s, i) => (i === index ? { ...s, done: true, doneOn: today.slice(0, 10) } : s));
  }
  if (index === lastDoneIndex(steps) && steps[index].done) {
    return steps.map((s, i) => (i === index ? { ...s, done: false, doneOn: null } : s));
  }
  return null;
}

export function addStep(steps: readonly WorkplanStep[], title: string, id: string): WorkplanStep[] | null {
  const clean = title.trim();
  if (!clean) return null;
  return [...steps, { id, title: clean, done: false, doneOn: null }];
}

/** Hapus langkah yang belum selesai. Langkah selesai tidak boleh dihapus (riwayat). */
export function removeStep(steps: readonly WorkplanStep[], index: number): WorkplanStep[] | null {
  if (!steps[index] || steps[index].done) return null;
  return steps.filter((_, i) => i !== index);
}

/** Geser urutan langkah, hanya di antara langkah yang belum selesai. */
export function moveStep(steps: readonly WorkplanStep[], index: number, direction: -1 | 1): WorkplanStep[] | null {
  const target = index + direction;
  if (!steps[index] || !steps[target]) return null;
  if (steps[index].done || steps[target].done) return null;
  const next = [...steps];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Progress alur kerja 0–100 (langkah selesai / total); null bila belum ada langkah. */
export function workflowProgress(steps: readonly WorkplanStep[] | null | undefined): number | null {
  if (!steps || steps.length === 0) return null;
  return Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
}

// ---------------------------------------------------------------------------
// Kejelasan ide & objektif
// ---------------------------------------------------------------------------

export const CLARITY_QUESTIONS: readonly { key: keyof WorkplanClarity; label: string; hint: string }[] = [
  { key: "objective", label: "Objektifnya apa?", hint: "Satu tujuan utama, bukan daftar fitur." },
  { key: "source", label: "Ide ini didapat dari mana / sumbernya apa?", hint: "Siapa yang menyampaikan, dari obrolan/meeting apa." },
  { key: "provenElsewhere", label: "Adakah orang yang sudah berhasil menjalankan ide ini?", hint: "Contoh kompetitor/brand lain, atau belum ada." },
  { key: "userNeed", label: "Masalah apa di divisi user, dan apakah user butuh ini?", hint: "Jangan hanya karena kelihatan keren dikerjakan." },
];

/** Pertanyaan kejelasan yang masih kosong (label). */
export function clarityMissing(clarity: WorkplanClarity): string[] {
  return CLARITY_QUESTIONS.filter((q) => !clarity[q.key].trim()).map((q) => q.label);
}

// ---------------------------------------------------------------------------
// Tanggal, follow-up mingguan, serah terima
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Tanggal hari ini di WIB (YYYY-MM-DD). */
export function todayWib(now: Date = new Date()): string {
  return new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Selisih hari kalender a → b (b - a). */
export function daysBetween(a: string, b: string): number {
  const ta = Date.parse(`${a.slice(0, 10)}T00:00:00Z`);
  const tb = Date.parse(`${b.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
  return Math.round((tb - ta) / DAY_MS);
}

/**
 * Tanggal weekly follow-up berikutnya (Kamis 12.00–13.00 WIB). Bila hari ini Kamis
 * dan belum lewat 13.00 WIB, hari ini; selain itu Kamis berikutnya.
 */
export function nextWeeklyMeeting(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const day = wib.getUTCDay(); // 4 = Kamis
  let add = (4 - day + 7) % 7;
  if (add === 0 && wib.getUTCHours() >= 13) add = 7;
  return new Date(wib.getTime() + add * DAY_MS).toISOString().slice(0, 10);
}

/** Tanggal update progres terakhir, null bila belum pernah. Dengan `today`, tanggal ke depan diabaikan. */
export function lastUpdateOn(workplan: ProjectWorkplan | null | undefined, today?: string): string | null {
  const dates = (workplan?.updates ?? []).map((u) => u.on).filter((on) => on && (!today || on <= today)).sort();
  return dates.length ? dates[dates.length - 1] : null;
}

/** "hari ini" / "kemarin" / "5 hari lalu"; tanggal ke depan -> "3 hari lagi". */
export function relativeDays(date: string, today: string): string {
  const d = daysBetween(date, today);
  if (d === 0) return "hari ini";
  if (d === 1) return "kemarin";
  if (d === -1) return "besok";
  return d > 0 ? `${d} hari lalu` : `${-d} hari lagi`;
}

export const FUTURE_UPDATE = "Tanggal update tidak boleh di masa depan. Update mencatat yang sudah terjadi.";

/** Notulensi terbaru di atas. */
export function sortedMeetings(meetings: readonly WorkplanMeeting[]): WorkplanMeeting[] {
  return [...meetings].sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id));
}

/** Update progres terbaru di atas. */
export function sortedUpdates(updates: readonly WorkplanUpdate[]): WorkplanUpdate[] {
  return [...updates].sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id));
}

/** Perlu di-follow-up bila belum ada update progres dalam `maxDays` hari terakhir. */
export function needsFollowUp(
  workplan: ProjectWorkplan | null | undefined,
  today: string,
  maxDays = 7,
): boolean {
  const last = lastUpdateOn(workplan, today);
  if (!last) return true;
  return daysBetween(last, today) > maxDays;
}

/** Hari sejak demo ke user (masa pemantauan); null bila belum demo. */
export function monitoringDays(handover: WorkplanHandover, today: string): number | null {
  if (!handover.demoToUserOn) return null;
  return Math.max(0, daysBetween(handover.demoToUserOn, today));
}

/** Syarat serah terima yang belum terpenuhi; proyek baru boleh Selesai bila kosong. */
export function handoverMissing(handover: WorkplanHandover): string[] {
  return [
    ...(handover.usedByUser ? [] : ["handover.used_by_user"]),
    ...(handover.maintenanceToDataIt ? [] : ["handover.maintenance_to_data_it"]),
  ];
}

export type HandoverStatus = "belum_demo" | "dipantau" | "siap_tutup" | "lewat_pantau";

/**
 * Status serah terima. Proyek "selesai" artinya sudah dipakai user dan maintenance
 * sudah diserahkan ke Data IT. Pemantauan ideal 1–2 minggu (14 hari).
 */
export function handoverStatus(handover: WorkplanHandover, today: string): HandoverStatus {
  if (handover.usedByUser && handover.maintenanceToDataIt) return "siap_tutup";
  const days = monitoringDays(handover, today);
  if (days == null) return "belum_demo";
  return days > 14 ? "lewat_pantau" : "dipantau";
}

export const HANDOVER_LABELS: Record<HandoverStatus, string> = {
  belum_demo: "Belum demo ke user",
  dipantau: "Dipantau (1–2 minggu)",
  siap_tutup: "Siap ditutup",
  lewat_pantau: "Lewat 2 minggu pemantauan",
};

/** URL daftar commit GitHub dari URL repo https://github.com/<owner>/<repo>; null bila bukan GitHub. */
export function githubCommitsUrl(repoUrl: string): string | null {
  const m = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec(repoUrl.trim());
  if (!m) return null;
  return `https://github.com/${m[1]}/${m[2]}/commits`;
}

/** Rp 1.500.000; null/kosong -> "—". */
export function formatRupiah(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

/** ID unik sederhana untuk entri baru (langkah, update, keputusan). */
export function newEntryId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Keputusan milik satu rapat weekly: yang dicatat pada hari rapat sampai sehari sebelum
 * rapat minggu berikutnya, supaya keputusan yang baru sempat ditulis hari Jumat/Senin tetap ikut.
 */
export function decisionsForMeeting(decisions: readonly WorkplanDecision[], meetingOn: string): WorkplanDecision[] {
  return decisions.filter((d) => {
    const days = daysBetween(meetingOn, d.on);
    return days >= 0 && days < 7;
  });
}

/**
 * Usul stop yang belum dijawab atasan (yang terakhir diajukan); null bila tidak ada.
 * Keputusan lanjut / hold biasa tidak menghapusnya, hanya jawaban atasan (`answers`).
 */
export function pendingStop(decisions: readonly WorkplanDecision[]): WorkplanDecision | null {
  const last = decisions.filter((d) => d.decision === "stop").at(-1);
  return last && !decisions.some((d) => d.answers === last.id) ? last : null;
}

/** Kamis yang agendanya sedang disiapkan: hari ini bila Kamis (seharian), selain itu Kamis berikutnya. */
export function agendaMeeting(today: string): string {
  const last = lastMeetingOnOrBefore(today);
  return last === today ? today : new Date(Date.parse(`${last}T00:00:00Z`) + 7 * DAY_MS).toISOString().slice(0, 10);
}

export interface WeeklyProgress {
  /** Update sejak rapat sebelumnya, terbaru di atas. */
  done: WorkplanUpdate[];
  next: string;
  blocker: string;
}

/** Isian opsional pada update progres; yang kosong tidak disimpan. */
export function updateExtras(next: string, blocker: string): Pick<WorkplanUpdate, "next" | "blocker"> {
  return { ...(next.trim() ? { next: next.trim() } : {}), ...(blocker.trim() ? { blocker: blocker.trim() } : {}) };
}

/** Isi agenda Weekly satu proyek, diambil dari update progres dan alur kerja. */
export function weeklyProgress(wp: ProjectWorkplan, meetingOn: string): WeeklyProgress {
  const known = sortedUpdates(wp.updates).filter((u) => u.on <= meetingOn);
  const step = wp.steps[currentStepIndex(wp.steps)];
  return {
    done: known.filter((u) => daysBetween(u.on, meetingOn) <= 7),
    next: known[0]?.next ?? step?.title ?? "",
    blocker: known[0]?.blocker ?? "",
  };
}

/** Ubah hold / lanjut sekaligus mencatatnya di riwayat keputusan. */
export function changeHold(
  wp: ProjectWorkplan,
  change: { hold: boolean; wasHold: boolean; reason: string; by: string; today: string; id: string; /** diputuskan atasan, jadi usul stop yang menunggu ikut terjawab */ byAtasan?: boolean },
): ProjectWorkplan {
  const { hold, wasHold, reason, by, today, id } = change;
  const stop = change.byAtasan ? pendingStop(wp.decisions) : null;
  return {
    ...wp,
    holdReason: hold ? reason : "",
    holdDecidedBy: hold ? by : "",
    holdSince: hold ? (wasHold && wp.holdSince ? wp.holdSince : today) : null,
    decisions: [...wp.decisions, { id, on: today, decision: hold ? "hold" : "lanjut", note: reason, by: by || "—", ...(stop ? { answers: stop.id } : {}) }],
  };
}

/** Kamis terakhir pada atau sebelum `today` (dipakai sebagai tanggal notulen). */
export function lastMeetingOnOrBefore(today: string): string {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay();
  return new Date(Date.parse(`${today}T00:00:00Z`) - ((day - 4 + 7) % 7) * DAY_MS).toISOString().slice(0, 10);
}
