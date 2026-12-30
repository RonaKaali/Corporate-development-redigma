import type { IdeaSummary, Stage, WeeklyDecisionKind } from "./types";
import { PROJECT_STEPS, formatTanggalId, picLabel, progressValue, splitPicNames } from "./tracker";
import {
  clarityMissing,
  currentStepIndex,
  daysBetween,
  decisionsForMeeting,
  handoverStatus,
  lastUpdateOn,
  needsFollowUp,
  normalizeWorkplan,
  pendingStop,
} from "./workplan";

/**
 * Alat bantu operasional Corporate Development (dasbor, pipeline, weekly).
 * Semua fungsi murni: data masuk → daftar/angka keluar.
 */

export { splitPicNames };

/** Index langkah besar (0–4) untuk sebuah tahap; -1 untuk "tidak dilanjutkan". */
export function stepIndexOf(stage: Stage): number {
  return PROJECT_STEPS.findIndex((s) => s.stages.includes(stage));
}

/**
 * Proyek yang wajib rutin update progres: aktif, tidak hold, dan sudah masuk
 * Perencanaan ke atas. Ide yang masih di "Ide Masuk"/"Inisiasi" belum dikerjakan,
 * jadi belum dikejar update progresnya.
 */
export function isStale(idea: IdeaSummary, today: string): boolean {
  if (idea.status !== "aktif" || idea.onHold || stepIndexOf(idea.currentStage) < 2) return false;
  return needsFollowUp(normalizeWorkplan(idea.workplan), today);
}

// ---------------------------------------------------------------------------
// Perlu perhatian
// ---------------------------------------------------------------------------

export type AttentionKind =
  | "usul_stop"
  | "terlambat"
  | "deadline_dekat"
  | "follow_up"
  | "hold_tanpa_alasan"
  | "lewat_pantau"
  | "kejelasan_kurang"
  | "tanpa_pic";

export interface AttentionItem {
  ideaId: string;
  title: string;
  kind: AttentionKind;
  label: string;
  severity: "tinggi" | "sedang";
}

const SEVERITY_ORDER = { tinggi: 0, sedang: 1 } as const;

/** Daftar hal yang perlu ditindaklanjuti hari ini, paling mendesak di atas. */
export function attentionItems(ideas: readonly IdeaSummary[], today: string): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const idea of ideas) {
    if (idea.status !== "aktif") continue;
    const wp = normalizeWorkplan(idea.workplan);
    const push = (kind: AttentionKind, label: string, severity: AttentionItem["severity"]) =>
      out.push({ ideaId: idea.id, title: idea.title, kind, label, severity });
    const step = stepIndexOf(idea.currentStage);

    const stop = pendingStop(wp.decisions);
    if (stop) push("usul_stop", `Usul stop sejak ${formatTanggalId(stop.on)}, menunggu keputusan atasan`, "tinggi");
    if (idea.onHold) {
      if (!wp.holdReason.trim()) push("hold_tanpa_alasan", "Hold tanpa alasan tercatat", "sedang");
      continue;
    }
    if (idea.targetOn) {
      const left = daysBetween(today, idea.targetOn);
      if (left < 0) push("terlambat", `Terlambat ${-left} hari dari target ${formatTanggalId(idea.targetOn)}`, "tinggi");
      else if (left <= 7) push("deadline_dekat", left === 0 ? "Target hari ini" : `Target ${left} hari lagi`, "sedang");
    }
    if (handoverStatus(wp.handover, today) === "lewat_pantau") {
      push("lewat_pantau", "Pemantauan lewat 2 minggu — putuskan tutup / serahkan ke Data IT", "tinggi");
    }
    if (step >= 2 && !picLabel(idea)) push("tanpa_pic", "Belum ada PIC", "tinggi");
    if (step <= 1 && clarityMissing(wp.clarity).length > 0) {
      push("kejelasan_kurang", `${clarityMissing(wp.clarity).length} pertanyaan kejelasan belum dijawab`, "sedang");
    }
    if (isStale(idea, today)) {
      const last = lastUpdateOn(wp, today);
      push("follow_up", last ? `Tidak ada update sejak ${formatTanggalId(last)}` : "Belum pernah update progres", "sedang");
    }
  }
  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

// ---------------------------------------------------------------------------
// Beban kerja PIC
// ---------------------------------------------------------------------------

export interface PicLoad {
  name: string;
  active: number;
  hold: number;
  stale: number;
  avgProgress: number | null;
  ideaIds: string[];
}

/** Beban kerja per orang dari proyek aktif (selesai/tidak dilanjutkan tidak dihitung). */
export function picWorkload(ideas: readonly IdeaSummary[], today: string): PicLoad[] {
  const map = new Map<string, PicLoad & { progressSum: number; progressN: number }>();
  for (const idea of ideas) {
    if (idea.status !== "aktif") continue;
    for (const name of splitPicNames(idea.picName)) {
      const key = name.toLowerCase();
      const row = map.get(key) ?? { name, active: 0, hold: 0, stale: 0, avgProgress: null, ideaIds: [], progressSum: 0, progressN: 0 };
      row.ideaIds.push(idea.id);
      if (idea.onHold) row.hold += 1;
      else {
        row.active += 1;
        if (isStale(idea, today)) row.stale += 1;
      }
      const p = progressValue(idea);
      if (p != null) {
        row.progressSum += p;
        row.progressN += 1;
      }
      map.set(key, row);
    }
  }
  return [...map.values()]
    .map(({ progressSum, progressN, ...row }) => ({
      ...row,
      avgProgress: progressN ? Math.round(progressSum / progressN) : null,
    }))
    .sort((a, b) => b.active + b.hold - (a.active + a.hold) || a.name.localeCompare(b.name, "id"));
}

// ---------------------------------------------------------------------------
// Timeline (mulai → target)
// ---------------------------------------------------------------------------

export interface TimelineRow {
  idea: IdeaSummary;
  /** posisi & lebar batang dalam persen (0–100) terhadap rentang timeline */
  left: number;
  width: number;
  late: boolean;
}

export interface TimelineTick {
  date: string;
  pct: number;
  label: string;
}

export interface Timeline {
  start: string;
  end: string;
  todayPct: number | null;
  rows: TimelineRow[];
  /** awal tiap bulan (garis tebal + nama bulan) */
  months: TimelineTick[];
  /** tiap Senin (garis tipis + tanggal) */
  weeks: TimelineTick[];
}

const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
function monthEnd(d: string): string {
  const [y, m] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/**
 * Timeline proyek aktif/selesai yang punya tanggal mulai & target. Rentang dibulatkan
 * ke awal/akhir bulan supaya sumbu tanggal rapi. null bila tidak ada sama sekali.
 */
export function buildTimeline(ideas: readonly IdeaSummary[], today: string): Timeline | null {
  const dated = ideas.filter((i) => i.startsOn && i.targetOn && i.status !== "tidak_dilanjutkan");
  if (dated.length === 0) return null;
  const starts = dated.map((i) => i.startsOn!.slice(0, 10));
  const ends = dated.map((i) => i.targetOn!.slice(0, 10));
  const start = monthStart([...starts, today].sort()[0]);
  const end = monthEnd([...ends, today].sort().at(-1)!);
  const span = Math.max(1, daysBetween(start, end));
  const pct = (d: string) => Math.min(100, Math.max(0, (daysBetween(start, d) / span) * 100));
  const rows = dated
    .map((idea) => {
      const left = pct(idea.startsOn!);
      const right = pct(idea.targetOn!);
      return {
        idea,
        left,
        width: Math.max(1.5, right - left),
        late: idea.status === "aktif" && !idea.onHold && daysBetween(today, idea.targetOn!) < 0,
      };
    })
    .sort((a, b) => a.idea.targetOn!.localeCompare(b.idea.targetOn!) || a.left - b.left);

  const months: TimelineTick[] = [];
  for (let d = start; d <= end; d = addDays(monthEnd(d), 1)) {
    const [y, m] = d.split("-").map(Number);
    months.push({ date: d, pct: pct(d), label: `${MONTHS_ID[m - 1]} ${y}` });
  }
  const weeks: TimelineTick[] = [];
  const first = new Date(`${start}T00:00:00Z`).getUTCDay(); // 1 = Senin
  for (let d = addDays(start, (8 - first) % 7); d <= end; d = addDays(d, 7)) {
    weeks.push({ date: d, pct: pct(d), label: String(Number(d.slice(8, 10))) });
  }
  return { start, end, todayPct: pct(today), rows, months, weeks };
}

// ---------------------------------------------------------------------------
// Ringkasan weekly untuk dibagikan (WhatsApp)
// ---------------------------------------------------------------------------

export const DECISION_KIND_LABELS: Record<WeeklyDecisionKind, string> = {
  lanjut: "Lanjut",
  hold: "Hold",
  stop: "Usul stop",
};

/** Teks ringkasan weekly siap tempel ke grup WhatsApp. */
export function weeklySummaryText(ideas: readonly IdeaSummary[], meetingDate: string, today: string, tasks: readonly string[] = []): string {
  const lines: string[] = [`*Weekly Corporate Development — ${formatTanggalId(meetingDate)}*`, ""];
  const active = ideas.filter((i) => i.status === "aktif");
  const ordered = [...active].sort((a, b) => stepIndexOf(a.currentStage) - stepIndexOf(b.currentStage));
  for (const idea of ordered) {
    const wp = normalizeWorkplan(idea.workplan);
    const step = PROJECT_STEPS[stepIndexOf(idea.currentStage)]?.label ?? "-";
    const progress = progressValue(idea);
    lines.push(`• *${idea.title}* — ${step}${progress != null ? ` (${progress}%)` : ""}${idea.onHold ? " — HOLD" : ""}`);
    lines.push(`  PIC: ${picLabel(idea) ?? "-"} · Target: ${formatTanggalId(idea.targetOn)}`);
    const idx = currentStepIndex(wp.steps);
    if (wp.steps.length && idx >= 0) lines.push(`  Langkah: ${idx + 1}/${wp.steps.length} ${wp.steps[idx].title}`);
    if (idea.onHold && wp.holdReason) lines.push(`  Alasan hold: ${wp.holdReason}`);
    const decision = decisionsForMeeting(wp.decisions, meetingDate).sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id))[0];
    if (decision) {
      lines.push(`  Keputusan: ${DECISION_KIND_LABELS[decision.decision]}${decision.note ? ` — ${decision.note}` : ""}`);
    }
    if (isStale(idea, today)) lines.push("  ⚠ Perlu update progres");
  }
  if (tasks.length) lines.push("", "*Tugas:*", ...tasks.map((t) => `• ${t}`));
  const done = ideas.filter((i) => i.status === "selesai");
  if (done.length) {
    lines.push("", `Selesai (sudah dipakai user): ${done.map((i) => i.title).join(", ")}`);
  }
  return lines.join("\n");
}

export interface AttentionGroup {
  ideaId: string;
  title: string;
  severity: AttentionItem["severity"];
  labels: string[];
  kinds: AttentionKind[];
}

/** Catatan perhatian dikelompokkan per proyek (satu baris per proyek). */
export function groupAttention(items: readonly AttentionItem[]): AttentionGroup[] {
  const map = new Map<string, AttentionGroup>();
  for (const it of items) {
    const row = map.get(it.ideaId) ?? { ideaId: it.ideaId, title: it.title, severity: it.severity, labels: [], kinds: [] };
    row.labels.push(it.label);
    if (!row.kinds.includes(it.kind)) row.kinds.push(it.kind);
    if (it.severity === "tinggi") row.severity = "tinggi";
    map.set(it.ideaId, row);
  }
  return [...map.values()].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

// ---------------------------------------------------------------------------
// Tombol tindakan untuk tiap catatan "Perlu tindakan"
// ---------------------------------------------------------------------------

export type DetailTabKey = "ringkasan" | "kerja" | "notulensi" | "bd" | "pm" | "riwayat";

const DETAIL_TABS: readonly DetailTabKey[] = ["ringkasan", "kerja", "notulensi", "bd", "pm", "riwayat"];

export function isDetailTab(value: string | undefined): value is DetailTabKey {
  return !!value && (DETAIL_TABS as readonly string[]).includes(value);
}

export type AttentionAction =
  /** Tulis update progres langsung dari dashboard (jendela cepat). */
  | { kind: "quick_update"; label: string }
  /** Buka detail proyek di tab & bagian yang tepat (fokus = id judul kartu), atau langsung mode edit. */
  | { kind: "open"; label: string; tab: DetailTabKey; focus?: string; edit?: boolean };

const ACTIONS: Record<AttentionKind, AttentionAction> = {
  usul_stop: { kind: "open", label: "Buka usul stop", tab: "ringkasan", focus: "usul-stop" },
  follow_up: { kind: "quick_update", label: "Tulis update" },
  terlambat: { kind: "open", label: "Ubah target", tab: "ringkasan", edit: true },
  deadline_dekat: { kind: "open", label: "Cek alur kerja", tab: "kerja", focus: "wp-flow" },
  hold_tanpa_alasan: { kind: "open", label: "Isi alasan hold", tab: "ringkasan", focus: "wp-hold" },
  lewat_pantau: { kind: "open", label: "Serah terima", tab: "kerja", focus: "wp-handover" },
  kejelasan_kurang: { kind: "open", label: "Jawab kejelasan", tab: "ringkasan", focus: "wp-clarity" },
  tanpa_pic: { kind: "open", label: "Tunjuk PIC", tab: "ringkasan", edit: true },
};

export function attentionAction(kind: AttentionKind): AttentionAction {
  return ACTIONS[kind];
}

/** Tombol untuk satu baris: urut sesuai catatannya, tanpa label ganda. */
export function attentionActions(kinds: readonly AttentionKind[]): AttentionAction[] {
  const out: AttentionAction[] = [];
  for (const kind of kinds) {
    const action = ACTIONS[kind];
    if (!out.some((a) => a.label === action.label)) out.push(action);
  }
  return out;
}

/** Alamat detail proyek dengan tab/fokus/edit (dipakai tombol tindakan). */
export function actionHref(ideaId: string, action: Extract<AttentionAction, { kind: "open" }>): string {
  const q = new URLSearchParams();
  if (action.edit) q.set("edit", "1");
  if (action.tab !== "ringkasan") q.set("tab", action.tab);
  if (action.focus) q.set("fokus", action.focus);
  const suffix = q.size ? `?${q}` : "";
  return `/bdpm/proyek/${encodeURIComponent(ideaId)}${suffix}`;
}
