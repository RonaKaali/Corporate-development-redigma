import type { IdeaStatus, IdeaSummary, Stage } from "./types";
import { workflowProgress } from "./workplan";

export type TrackerStatusFilter = "semua" | IdeaStatus | "hold";

export interface TrackerFilter {
  query?: string;
  pic?: string;
  stage?: Stage | "semua";
  stages?: readonly Stage[] | null;
  status?: TrackerStatusFilter;
}

/** Lima langkah besar proyek (objective transkrip), memetakan tahap rinci atasan. */
export const PROJECT_STEPS: readonly { label: string; hint: string; stages: readonly Stage[] }[] = [
  { label: "Ide Masuk", hint: "Wawancara & saring", stages: ["wawancara", "saring"] },
  { label: "Inisiasi", hint: "Kelayakan & keputusan", stages: ["validasi_scqa", "keputusan", "dokumen_kejelasan"] },
  { label: "Perencanaan", hint: "Objektif, PIC, anggaran", stages: ["perencanaan"] },
  { label: "Pelaksanaan", hint: "Eksekusi berurutan", stages: ["pelaksanaan"] },
  { label: "Pemantauan & Penutupan", hint: "Serah ke user / Data IT", stages: ["pemantauan", "penutupan", "selesai"] },
];

/** Nama PIC yang ditampilkan: picName bila ada, selain itu null (tampil "—"). */
export function picLabel(idea: IdeaSummary): string | null {
  const name = idea.picName?.trim();
  return name ? name : null;
}

export function filterTrackerIdeas(ideas: IdeaSummary[], filter: TrackerFilter): IdeaSummary[] {
  const q = (filter.query ?? "").trim().toLowerCase();
  return ideas.filter((idea) => {
    if (filter.pic && filter.pic !== "semua" && picLabel(idea) !== filter.pic) return false;
    if (filter.stage && filter.stage !== "semua" && idea.currentStage !== filter.stage) return false;
    if (filter.stages && !filter.stages.includes(idea.currentStage)) return false;
    if (filter.status === "hold") {
      if (!idea.onHold) return false;
    } else if (filter.status && filter.status !== "semua" && idea.status !== filter.status) {
      return false;
    }
    if (q) {
      const haystack = [idea.title, idea.proposerName, picLabel(idea) ?? "", idea.recipientUser ?? ""]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function trackerPicOptions(ideas: IdeaSummary[]): string[] {
  const names = new Set<string>();
  for (const idea of ideas) {
    const pic = picLabel(idea);
    if (pic) names.add(pic);
  }
  return [...names].sort((a, b) => a.localeCompare(b, "id"));
}

/**
 * Progress 0–100 yang aman ditampilkan. Progress isian manual didahulukan;
 * bila kosong, dihitung dari alur kerja (langkah selesai / total). null bila keduanya kosong.
 */
export function progressValue(idea: IdeaSummary): number | null {
  if (idea.progressPct == null || Number.isNaN(idea.progressPct)) {
    return workflowProgress(idea.workplan?.steps);
  }
  return Math.min(100, Math.max(0, Math.round(idea.progressPct)));
}

/** Tanggal YYYY-MM-DD -> "18 Des 2026". Kosong/tidak valid -> "—" (jujur, bukan karangan). */
export function formatTanggalId(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
