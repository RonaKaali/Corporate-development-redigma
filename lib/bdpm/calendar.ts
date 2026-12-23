import { DECISION_KIND_LABELS, isStale, stepIndexOf } from "./ops";
import { lastUpdateOn, normalizeWorkplan } from "./workplan";
import type { IdeaSummary } from "./types";

/**
 * Kalender proyek (permintaan Riski 23 Des 2026): rekap tanggal proyek di-update dan
 * pengingat jadwal update, target, serta meeting. Semua fungsi murni (tanpa I/O).
 */

export type CalendarKind = "jadwal_update" | "target" | "meeting" | "update" | "keputusan" | "langkah" | "mulai" | "demo";

export interface CalendarEvent {
  id: string;
  on: string;
  kind: CalendarKind;
  ideaId: string;
  ideaTitle: string;
  text: string;
  /** Pengingat yang sudah lewat (perlu ditindak sekarang). */
  overdue: boolean;
  /** Tab detail proyek yang dibuka saat diklik. */
  tab: "ringkasan" | "kerja" | "notulensi";
}

export const CALENDAR_KIND_LABELS: Record<CalendarKind, string> = {
  jadwal_update: "Jadwal update",
  target: "Target selesai",
  meeting: "Meeting",
  update: "Update progres",
  keputusan: "Keputusan",
  langkah: "Langkah selesai",
  mulai: "Mulai",
  demo: "Demo ke user",
};

/** Urutan tampil dalam satu tanggal: pengingat dulu, lalu rekap. */
const ORDER: readonly CalendarKind[] = ["jadwal_update", "target", "meeting", "update", "keputusan", "langkah", "mulai", "demo"];

/** Update progres ditunggu paling lambat 7 hari setelah update terakhir. */
export const UPDATE_EVERY_DAYS = 7;

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Proyek yang wajib rutin update: aktif, tidak hold, sudah Perencanaan ke atas (sama dengan isStale). */
const needsRoutineUpdate = (idea: IdeaSummary) => idea.status === "aktif" && !idea.onHold && stepIndexOf(idea.currentStage) >= 2;

export function calendarEvents(ideas: readonly IdeaSummary[], today: string): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  for (const idea of ideas) {
    const wp = normalizeWorkplan(idea.workplan);
    const add = (id: string, on: string | null | undefined, kind: CalendarKind, text: string, tab: CalendarEvent["tab"], overdue = false) => {
      if (on) out.push({ id: `${idea.id}-${id}`, on: on.slice(0, 10), kind, ideaId: idea.id, ideaTitle: idea.title, text, overdue, tab });
    };
    const running = idea.status === "aktif" && !idea.onHold;

    if (needsRoutineUpdate(idea)) {
      const last = lastUpdateOn(wp);
      if (isStale(idea, today)) {
        // Sudah lewat: tampil di hari ini supaya terus terlihat sampai di-update.
        add("jadwal", today, "jadwal_update", last ? "Lebih dari 7 hari tanpa update" : "Belum pernah di-update", "kerja", true);
      } else if (last) {
        add("jadwal", addDays(last, UPDATE_EVERY_DAYS), "jadwal_update", "Batas update berikutnya", "kerja");
      }
    }
    if (idea.status !== "tidak_dilanjutkan") {
      const target = idea.targetOn?.slice(0, 10);
      add("target", target, "target", running && target && target < today ? "Target sudah lewat" : "", "ringkasan", running && !!target && target < today);
      add("mulai", idea.startsOn, "mulai", "", "ringkasan");
    }
    for (const m of wp.meetings) {
      add(m.id, m.on, "meeting", m.title || "Meeting proyek", "notulensi");
      // Jadwal berikutnya tidak diulang kalau notulensinya sudah dibuat di tanggal itu.
      if (m.nextOn && !wp.meetings.some((x) => x.on === m.nextOn)) add(`${m.id}-next`, m.nextOn, "meeting", "Jadwal meeting berikutnya", "notulensi");
    }
    for (const u of wp.updates) add(u.id, u.on, "update", u.note, "kerja");
    for (const d of wp.decisions) add(d.id, d.on, "keputusan", `${DECISION_KIND_LABELS[d.decision]}${d.note ? `: ${d.note}` : ""}`, "ringkasan");
    for (const s of wp.steps) if (s.done) add(s.id, s.doneOn, "langkah", s.title, "kerja");
    add("demo", wp.handover.demoToUserOn, "demo", "", "kerja");
  }
  return out.sort(
    (a, b) => a.on.localeCompare(b.on) || Number(b.overdue) - Number(a.overdue) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.ideaTitle.localeCompare(b.ideaTitle, "id"),
  );
}

/** Pengingat: yang sudah lewat + jadwal update, target, dan meeting dalam `days` hari ke depan. */
export function reminders(events: readonly CalendarEvent[], today: string, days = 14): CalendarEvent[] {
  const until = addDays(today, days);
  return events
    .filter((e) => e.overdue || ((e.kind === "jadwal_update" || e.kind === "target" || e.kind === "meeting") && e.on >= today && e.on <= until))
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.on.localeCompare(b.on) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** Kotak kalender satu bulan, Senin–Minggu, termasuk hari dari bulan sebelah. month = "YYYY-MM". */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(first, i - offset));
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${month}-01T00:00:00Z`));
}

/** Weekly follow-up rutin: tiap Kamis. */
export const isWeeklyDay = (date: string): boolean => new Date(`${date}T00:00:00Z`).getUTCDay() === 4;
