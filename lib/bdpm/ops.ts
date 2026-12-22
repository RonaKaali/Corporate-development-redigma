import type { IdeaSummary, Stage, WeeklyDecisionKind } from "./types";
import { PROJECT_STEPS, formatTanggalId, picLabel, progressValue } from "./tracker";
import {
  clarityMissing,
  currentStepIndex,
  daysBetween,
  handoverStatus,
  lastUpdateOn,
  needsFollowUp,
  normalizeWorkplan,
} from "./workplan";

/**
 * Alat bantu operasional Corporate Development (dasbor, pipeline, weekly).
 * Semua fungsi murni: data masuk → daftar/angka keluar.
 */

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
      const last = lastUpdateOn(wp);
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

/** "Hilal & Mojo" → ["Hilal", "Mojo"]. */
export function splitPicNames(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(/\s*(?:&|,|\/|\bdan\b)\s*/i)
    .map((n) => n.trim())
    .filter(Boolean);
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
export function weeklySummaryText(ideas: readonly IdeaSummary[], meetingDate: string, today: string): string {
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
    const decision = [...wp.decisions].sort((a, b) => b.on.localeCompare(a.on))[0];
    if (decision && decision.on === meetingDate) {
      lines.push(`  Keputusan: ${DECISION_KIND_LABELS[decision.decision]}${decision.note ? ` — ${decision.note}` : ""}`);
    }
    if (isStale(idea, today)) lines.push("  ⚠ Perlu update progres");
  }
  const done = ideas.filter((i) => i.status === "selesai");
  if (done.length) {
    lines.push("", `Selesai (sudah dipakai user): ${done.map((i) => i.title).join(", ")}`);
  }
  return lines.join("\n");
}

/** Catatan perhatian dikelompokkan per proyek (satu baris per proyek). */
export function groupAttention(items: readonly AttentionItem[]): { ideaId: string; title: string; severity: AttentionItem["severity"]; labels: string[] }[] {
  const map = new Map<string, { ideaId: string; title: string; severity: AttentionItem["severity"]; labels: string[] }>();
  for (const it of items) {
    const row = map.get(it.ideaId) ?? { ideaId: it.ideaId, title: it.title, severity: it.severity, labels: [] };
    row.labels.push(it.label);
    if (it.severity === "tinggi") row.severity = "tinggi";
    map.set(it.ideaId, row);
  }
  return [...map.values()].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
