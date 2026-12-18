/** Pipeline stages for the Dasbor chevron row (cut r4, 2026-12-02).
 * Exclusive: every project is in exactly one stage, or excluded (no-go / ditunda).
 * Kept independent of domain.ts to avoid import cycles. Phase rules match domain.ts:
 * a phase is complete iff it has deliverables and every one is done; the first
 * incomplete phase is active.
 */
import type { Phase, Project } from "./types";
import { PEMANTAUAN_STARTS_AT_LAST_PHASE } from "./config";

export const PIPELINE_STAGES = ["inisiasi", "perencanaan", "eksekusi", "pemantauan", "penutupan"] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const PIPELINE_META: Record<
  PipelineStage,
  { n: number; label: string; shortLabel: string; href: string }
> = {
  inisiasi: { n: 1, label: "Inisiasi", shortLabel: "Inisiasi", href: "/projects/?tahap=inisiasi" },
  perencanaan: { n: 2, label: "Perencanaan", shortLabel: "Rencana", href: "/projects/?tahap=perencanaan" },
  eksekusi: { n: 3, label: "Eksekusi", shortLabel: "Eksekusi", href: "/projects/?tahap=eksekusi" },
  pemantauan: { n: 4, label: "Pemantauan", shortLabel: "Pantau", href: "/projects/?tahap=pemantauan" },
  penutupan: { n: 5, label: "Penutupan", shortLabel: "Tutup", href: "/projects/?tahap=penutupan" },
};

/** Steps 1-5 of the Riski flow = arrow 1 Inisiasi. */
const INITIATION_STAGES = new Set(["ide", "wawancara", "pilih_brainstorm", "brainstorm_scqa", "acc_identitas"]);

function phaseComplete(phase: Phase): boolean {
  if (phase.deliverables.length === 0) return false;
  return phase.deliverables.every((d) => d.done);
}

/** Index of the first incomplete phase, or -1 if every phase is complete (or there are none). */
function activePhaseIndex(project: Project): number {
  return project.phases.findIndex((ph) => !phaseComplete(ph));
}

export function isNoGo(project: Project): boolean {
  return project.stage === "tidak_dilanjutkan";
}

/** Ditunda is a PRD status, not a pipeline stage. no-go and closed projects are not counted here. */
export function isDitunda(project: Project): boolean {
  return project.prdStatus === "ditunda" && !isNoGo(project) && project.stage !== "selesai";
}

export function parsePipelineStage(value: string | null | undefined): PipelineStage | "" {
  if (value && (PIPELINE_STAGES as readonly string[]).includes(value)) return value as PipelineStage;
  return "";
}

export function pipelineStageOf(project: Project): PipelineStage | null {
  if (isNoGo(project) || isDitunda(project)) return null;
  if (project.stage === "selesai") return "penutupan";
  if (INITIATION_STAGES.has(project.stage)) return "inisiasi";
  if (project.stage === "perencanaan") return "perencanaan";
  if (project.stage === "pengerjaan") {
    const last = project.phases.length - 1;
    if (last < 0) return "eksekusi";
    const active = activePhaseIndex(project);
    // All phases complete but not closed -> Pemantauan. Last phase active (default: Evaluasi) -> Pemantauan
    // only while PEMANTAUAN_STARTS_AT_LAST_PHASE (unconfirmed by Riski, lib/rd/config.ts).
    if (active === -1) return "pemantauan";
    if (active === last && PEMANTAUAN_STARTS_AT_LAST_PHASE) return "pemantauan";
    return "eksekusi";
  }
  return null;
}

export function hasPipelineAlert(project: Project): boolean {
  if (project.rag === "merah") return true;
  return project.escalations.some((e) => e.status === "terbuka");
}

export interface PipelineStageStat {
  stage: PipelineStage;
  n: number;
  label: string;
  shortLabel: string;
  href: string;
  count: number;
  alertCount: number;
  ids: string[];
}

export interface PipelineStats {
  /** "Ide masuk: N" on arrow 1 = every idea ever submitted (all projects, incl. no-go, ditunda, closed, archived). */
  ideMasuk: number;
  stages: PipelineStageStat[];
  noGo: number;
  ditunda: number;
}

export function pipelineStats(projects: readonly Project[]): PipelineStats {
  const buckets: Record<PipelineStage, { ids: string[]; alerts: string[] }> = {
    inisiasi: { ids: [], alerts: [] },
    perencanaan: { ids: [], alerts: [] },
    eksekusi: { ids: [], alerts: [] },
    pemantauan: { ids: [], alerts: [] },
    penutupan: { ids: [], alerts: [] },
  };
  let noGo = 0;
  let ditunda = 0;

  for (const p of projects) {
    if (isNoGo(p)) {
      noGo += 1;
      continue;
    }
    if (isDitunda(p)) {
      ditunda += 1;
      continue;
    }
    const stage = pipelineStageOf(p);
    if (!stage) continue;
    buckets[stage].ids.push(p.id);
    if (hasPipelineAlert(p)) buckets[stage].alerts.push(p.id);
  }

  return {
    ideMasuk: projects.length,
    stages: PIPELINE_STAGES.map((stage) => {
      const meta = PIPELINE_META[stage];
      const b = buckets[stage];
      return {
        stage,
        n: meta.n,
        label: meta.label,
        shortLabel: meta.shortLabel,
        href: meta.href,
        count: b.ids.length,
        alertCount: b.alerts.length,
        ids: b.ids,
      };
    }),
    noGo,
    ditunda,
  };
}
