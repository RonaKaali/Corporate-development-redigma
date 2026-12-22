"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RagBadge, StageBadge } from "@/components/bdpm/common";
import { BOARD_STAGES, PRIORITY_LABELS, STATUS_LABELS, stageTitle } from "@/lib/bdpm/labels";
import {
  filterTrackerIdeas,
  formatTanggalId,
  picLabel,
  progressValue,
  trackerPicOptions,
  type TrackerStatusFilter,
} from "@/lib/bdpm/tracker";
import type { IdeaSummary, Stage } from "@/lib/bdpm/types";
import { needsFollowUp, normalizeWorkplan, todayWib } from "@/lib/bdpm/workplan";

/** Tabel tracker proyek: PIC, tahap, progress %, tanggal mulai/target, prioritas, status/hold, RAG. */
export function ProjectTracker({
  ideas,
  stepStages = null,
  stepLabel = null,
  onClearStep,
}: {
  ideas: IdeaSummary[];
  stepStages?: readonly Stage[] | null;
  stepLabel?: string | null;
  onClearStep?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [pic, setPic] = useState("semua");
  const [stage, setStage] = useState<Stage | "semua">("semua");
  const [status, setStatus] = useState<TrackerStatusFilter>("semua");

  const today = todayWib();
  const picOptions = useMemo(() => trackerPicOptions(ideas), [ideas]);
  const rows = useMemo(
    () => filterTrackerIdeas(ideas, { query, pic, stage, stages: stepStages, status }),
    [ideas, query, pic, stage, stepStages, status],
  );

  return (
    <section id="tracker-proyek" className="ocard flex min-w-0 flex-col gap-3 scroll-mt-4" aria-labelledby="tracker-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tracker-heading" className="text-sm font-bold">
          Tracker proyek
        </h2>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {stepLabel ? (
            <button type="button" className="chip" onClick={onClearStep} aria-label="Hapus filter langkah">
              Langkah: {stepLabel} ✕
            </button>
          ) : null}
          {rows.length} dari {ideas.length} proyek
        </span>
      </div>

      <div className="grid min-w-0 gap-2 md:grid-cols-4">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold">
          Cari proyek / PIC
          <input
            className="field-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="cth. Motion Craft"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold">
          PIC
          <select className="field-input" value={pic} onChange={(e) => setPic(e.target.value)}>
            <option value="semua">Semua PIC</option>
            {picOptions.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold">
          Tahap
          <select className="field-input" value={stage} onChange={(e) => setStage(e.target.value as Stage | "semua")}>
            <option value="semua">Semua tahap</option>
            {[...BOARD_STAGES, "selesai" as const, "tidak_dilanjutkan" as const].map((st) => (
              <option key={st} value={st}>{stageTitle(st)}</option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold">
          Status
          <select className="field-input" value={status} onChange={(e) => setStatus(e.target.value as TrackerStatusFilter)}>
            <option value="semua">Semua status</option>
            <option value="aktif">Aktif</option>
            <option value="hold">Hold</option>
            <option value="selesai">Selesai</option>
            <option value="tidak_dilanjutkan">Tidak dilanjutkan</option>
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada proyek yang cocok dengan filter ini.</p>
      ) : (
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-semibold">Proyek</th>
                <th className="py-2 pr-3 font-semibold">PIC</th>
                <th className="py-2 pr-3 font-semibold">Tahap</th>
                <th className="py-2 pr-3 font-semibold">Progress</th>
                <th className="py-2 pr-3 font-semibold">Mulai</th>
                <th className="py-2 pr-3 font-semibold">Target</th>
                <th className="py-2 pr-3 font-semibold">Prioritas</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 font-semibold">RAG</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((idea) => {
                const progress = progressValue(idea);
                return (
                  <tr key={idea.id} className="border-b border-border align-top">
                    <td className="py-2 pr-3">
                      <Link href={`/bdpm/ide/${idea.id}`} className="link font-semibold break-words">
                        {idea.title}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">{picLabel(idea) ?? "—"}</td>
                    <td className="py-2 pr-3"><StageBadge stage={idea.currentStage} /></td>
                    <td className="py-2 pr-3">
                      {progress == null ? (
                        "—"
                      ) : (
                        <div className="flex min-w-[110px] items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                            <div className="h-full rounded-full bg-current opacity-70" style={{ width: `${progress}%` }} />
                          </div>
                          <span className="text-xs font-bold">{progress}%</span>
                        </div>
                      )}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatTanggalId(idea.startsOn)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatTanggalId(idea.targetOn)}</td>
                    <td className="py-2 pr-3">{idea.priority ? PRIORITY_LABELS[idea.priority] : "—"}</td>
                    <td className="py-2 pr-3">
                      <span className="flex flex-wrap items-center gap-1">
                        {STATUS_LABELS[idea.status]}
                        {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
                        {idea.status === "aktif" && !idea.onHold && needsFollowUp(normalizeWorkplan(idea.workplan), today) ? (
                          <span className="badge badge-proses" title="Tidak ada update progres lebih dari 7 hari">Follow-up</span>
                        ) : null}
                      </span>
                    </td>
                    <td className="py-2">{idea.rag ? <RagBadge rag={idea.rag} /> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
