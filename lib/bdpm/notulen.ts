import type { IdeaSummary, WorkplanMeeting } from "./types";
import { PROJECT_STEPS, formatTanggalId, picLabel, progressValue } from "./tracker";
import { DECISION_KIND_LABELS, isStale, stepIndexOf } from "./ops";
import { currentStepIndex, decisionsForMeeting, normalizeWorkplan } from "./workplan";

/**
 * Notulen rapat weekly dari transkrip. Tanpa AI: transkrip dirapikan per baris,
 * baris yang menyebut nama proyek dikelompokkan ke proyek itu, lalu digabung
 * dengan status proyek & keputusan rapat yang dicatat di aplikasi.
 */

export interface TranscriptLine {
  time: string | null;
  text: string;
}

/** "00:00:01,000" / "00:01.500" / "00:01" → "00:01" (jam ditampilkan bila bukan 00). */
function shortTime(raw: string): string {
  const parts = raw.replace(/[,.]\d+$/, "").split(":");
  if (parts.length === 3) return parts[0] === "00" ? `${parts[1]}:${parts[2]}` : parts.join(":");
  return parts.join(":");
}

const SRT_TIME = /^(\d{1,2}:\d{2}(?::\d{2})?(?:[,.]\d+)?)\s*-->\s*\d{1,2}:\d{2}/;
const BRACKET_TIME = /^\[(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*-\s*\d{1,2}:\d{2}(?::\d{2})?)?\]\s*(.*)$/;

/**
 * Baca transkrip dari berbagai format: teks Whisper "[00:01 - 00:13] isi",
 * SRT, VTT, atau teks biasa. Baris kosong, nomor urut SRT, dan garis pemisah dibuang.
 */
export function parseTranscript(raw: string): TranscriptLine[] {
  const out: TranscriptLine[] = [];
  let pendingTime: string | null = null;
  for (const rawLine of raw.replace(/\r/g, "").split("\n")) {
    const line = rawLine.trim();
    if (!line || line === "WEBVTT" || /^[=\-_*]{3,}$/.test(line) || /^\d+$/.test(line)) continue;
    const srt = SRT_TIME.exec(line);
    if (srt) {
      pendingTime = shortTime(srt[1]);
      continue;
    }
    const br = BRACKET_TIME.exec(line);
    if (br) {
      if (br[2].trim()) out.push({ time: shortTime(br[1]), text: br[2].trim() });
      continue;
    }
    out.push({ time: pendingTime, text: line });
    pendingTime = null;
  }
  return out;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

/** Baris transkrip yang menyebut judul proyek (spasi/tanda baca diabaikan: "motioncraft" = "Motion Craft"). */
export function linesMentioning(lines: readonly TranscriptLine[], title: string): TranscriptLine[] {
  const key = norm(title);
  if (key.length < 3) return [];
  return lines.filter((l) => norm(l.text).includes(key));
}

/** "Kamis, 24 Desember 2026" */
export function formatTanggalPanjang(date: string): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
}

export interface NotulenTask {
  title: string;
  owner: string;
  dueOn: string;
  project: string | null;
  done: boolean;
}

export interface NotulenInput {
  date: string;
  participants: string;
  notetaker: string;
  extraNotes: string;
  sourceName: string;
  transcript: string;
  ideas: readonly IdeaSummary[];
  today: string;
  /** Tugas dari rapat ini dan yang masih terbuka dari rapat sebelumnya. */
  tasks?: readonly NotulenTask[];
  /** batas kutipan transkrip per proyek */
  maxQuotes?: number;
}

const line = (l: TranscriptLine) => (l.time ? `[${l.time}] ${l.text}` : l.text);
const cell = (s: string) => s.replace(/\|/g, "/").replace(/\n/g, " ");

/** Susun notulen lengkap (Markdown) — siap diunduh / disalin. */
export function buildNotulen(input: NotulenInput): string {
  const { date, ideas, today } = input;
  const maxQuotes = input.maxQuotes ?? 8;
  const lines = parseTranscript(input.transcript);
  const discussed = ideas
    .filter((i) => i.status === "aktif" || decisionsForMeeting(normalizeWorkplan(i.workplan).decisions, date).length > 0)
    .sort((a, b) => stepIndexOf(b.currentStage) - stepIndexOf(a.currentStage));

  const out: string[] = [];
  out.push("# Notulen Rapat Weekly — Corporate Development", "");
  out.push(`**Tanggal:** ${formatTanggalPanjang(date)}`);
  out.push("**Waktu:** 12.00–13.00 WIB");
  out.push(`**Peserta:** ${input.participants.trim() || "-"}`);
  out.push(`**Notulis:** ${input.notetaker.trim() || "-"}`);
  out.push(`**Sumber transkrip:** ${input.sourceName.trim() || "ditempel manual"} (${lines.length} baris)`, "");

  out.push("## 1. Ringkasan status proyek", "");
  out.push("| Proyek | Langkah | PIC | Progress | Target | Status |");
  out.push("|---|---|---|---|---|---|");
  for (const idea of discussed) {
    const p = progressValue(idea);
    out.push(
      `| ${cell(idea.title)} | ${PROJECT_STEPS[stepIndexOf(idea.currentStage)]?.label ?? "-"} | ${cell(picLabel(idea) ?? "-")} | ${p == null ? "-" : `${p}%`} | ${formatTanggalId(idea.targetOn)} | ${idea.onHold ? "Hold" : idea.status === "aktif" ? "Berjalan" : idea.status === "selesai" ? "Selesai" : "Tidak dilanjutkan"} |`,
    );
  }
  out.push("");

  out.push("## 2. Pembahasan per proyek", "");
  const decisionsToday: string[] = [];
  const undecided: string[] = [];
  for (const idea of discussed) {
    const wp = normalizeWorkplan(idea.workplan);
    const decisions = decisionsForMeeting(wp.decisions, date);
    const quotes = linesMentioning(lines, idea.title);
    out.push(`### ${idea.title}`);
    const p = progressValue(idea);
    out.push(`- Status: ${PROJECT_STEPS[stepIndexOf(idea.currentStage)]?.label ?? "-"}${p != null ? ` · ${p}%` : ""}${idea.onHold ? " · HOLD" : ""}`);
    const stepIdx = currentStepIndex(wp.steps);
    if (wp.steps.length) out.push(`- Langkah sekarang: ${stepIdx === -1 ? "semua langkah selesai" : `${stepIdx + 1}/${wp.steps.length} ${wp.steps[stepIdx].title}`}`);
    if (idea.onHold && wp.holdReason) out.push(`- Alasan hold: ${wp.holdReason}`);
    if (decisions.length) {
      for (const d of decisions) {
        const text = `${DECISION_KIND_LABELS[d.decision]}${d.note ? ` — ${d.note}` : ""}${d.by ? ` (oleh ${d.by})` : ""}${d.on === date ? "" : `, dicatat ${formatTanggalId(d.on)}`}`;
        out.push(`- **Keputusan rapat:** ${text}`);
        decisionsToday.push(`${idea.title}: ${text}`);
      }
    } else {
      undecided.push(idea.title);
    }
    if (quotes.length) {
      out.push("- Yang dibahas (kutipan transkrip):");
      for (const q of quotes.slice(0, maxQuotes)) out.push(`  - ${line(q)}`);
      if (quotes.length > maxQuotes) out.push(`  - …dan ${quotes.length - maxQuotes} kutipan lain di lampiran transkrip`);
    } else {
      out.push("- Tidak disebut namanya di transkrip.");
    }
    out.push("");
  }

  out.push("## 3. Keputusan & tindak lanjut", "");
  if (decisionsToday.length) for (const d of decisionsToday) out.push(`- ${d}`);
  else out.push("- Belum ada keputusan yang dicatat di aplikasi untuk rapat ini.");
  if (input.tasks?.length) {
    out.push("", "### Tugas", "", "| Tugas | Siapa | Tenggat | Proyek | Status |", "|---|---|---|---|---|");
    for (const t of input.tasks) {
      out.push(`| ${cell(t.title)} | ${cell(t.owner)} | ${formatTanggalId(t.dueOn)} | ${cell(t.project ?? "Umum")} | ${t.done ? "Selesai" : t.dueOn < today ? "Lewat tenggat" : "Terbuka"} |`);
    }
    out.push("");
  }
  const stale = discussed.filter((i) => isStale(i, today)).map((i) => i.title);
  if (stale.length) out.push(`- Perlu update progres: ${stale.join(", ")}`);
  if (undecided.length && decisionsToday.length) out.push(`- Belum ada keputusan: ${undecided.join(", ")}`);
  out.push("");

  if (input.extraNotes.trim()) {
    out.push("## 4. Catatan lain", "", input.extraNotes.trim(), "");
  }

  out.push("## Lampiran: Transkrip lengkap", "");
  if (lines.length) for (const l of lines) out.push(`- ${line(l)}`);
  else out.push("- (Transkrip kosong)");
  return out.join("\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

/** Markdown notulen → HTML sederhana yang bisa dibuka Microsoft Word (.doc). */
export function notulenToWordHtml(markdown: string, title: string): string {
  const html: string[] = [];
  let inList = 0;
  let inTable = false;
  const closeLists = (to = 0) => {
    while (inList > to) {
      html.push("</ul>");
      inList -= 1;
    }
  };
  for (const raw of markdown.split("\n")) {
    if (raw.startsWith("|")) {
      closeLists();
      const cells = raw.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) continue;
      if (!inTable) {
        html.push('<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-size:10pt">');
        html.push(`<tr>${cells.map((c) => `<th style="background:#e8eef6">${inline(c)}</th>`).join("")}</tr>`);
        inTable = true;
      } else {
        html.push(`<tr>${cells.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`);
      }
      continue;
    }
    if (inTable) {
      html.push("</table>");
      inTable = false;
    }
    const m = /^(\s*)- (.*)$/.exec(raw);
    if (m) {
      const depth = Math.floor(m[1].length / 2) + 1;
      while (inList < depth) {
        html.push("<ul>");
        inList += 1;
      }
      closeLists(depth);
      html.push(`<li>${inline(m[2])}</li>`);
      continue;
    }
    closeLists();
    if (raw.startsWith("### ")) html.push(`<h3>${inline(raw.slice(4))}</h3>`);
    else if (raw.startsWith("## ")) html.push(`<h2>${inline(raw.slice(3))}</h2>`);
    else if (raw.startsWith("# ")) html.push(`<h1>${inline(raw.slice(2))}</h1>`);
    else if (raw.trim()) html.push(`<p>${inline(raw)}</p>`);
  }
  closeLists();
  if (inTable) html.push("</table>");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#111}h1{font-size:18pt;color:#07569D}h2{font-size:14pt;color:#07569D;margin-top:18pt}h3{font-size:12pt;margin-bottom:2pt}p{margin:2pt 0}</style>
</head><body>${html.join("\n")}</body></html>`;
}

/** Nama file aman: "Notulen Weekly Corporate Development 2026-12-24". */
export function notulenFileName(date: string): string {
  return `Notulen Weekly Corporate Development ${date.slice(0, 10)}`;
}

/** Notulensi satu meeting proyek → Markdown (dipakai untuk unduhan Word). */
export function meetingToMarkdown(projectTitle: string, m: WorkplanMeeting): string {
  // Baris isian yang kebetulan berawalan "#" atau "|" tidak boleh terbaca sebagai judul / tabel.
  const body = (text: string) => text.split("\n").map((l) => l.replace(/^(\s*)([#|])/, "$1\u200b$2"));
  const out = [`# Notulensi Meeting: ${projectTitle}`, "", `**Topik:** ${m.title || "-"}`, `**Tanggal:** ${formatTanggalPanjang(m.on)}`, `**Peserta:** ${m.participants || "-"}`, `**Notulis:** ${m.by || "-"}`, ""];
  if (m.notes) out.push("## Hasil meeting", "", ...body(m.notes), "");
  if (m.followUp) out.push("## Tindak lanjut", "", ...body(m.followUp), "");
  if (m.nextOn) out.push(`**Meeting berikutnya:** ${formatTanggalPanjang(m.nextOn)}`);
  return out.join("\n");
}
