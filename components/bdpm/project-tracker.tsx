"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { RagBadge, StageBadge } from "@/components/bdpm/common";
import { PicChips, ProgressBar } from "@/components/bdpm/ui-bits";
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
import { lastUpdateOn, relativeDays, todayWib } from "@/lib/bdpm/workplan";
import { isStale } from "@/lib/bdpm/ops";

/** Tabel tracker proyek: PIC, tahap, progress %, update terakhir, prioritas, status/hold, RAG. */
export function ProjectTracker({
  ideas,
  stepStages = null,
  stepLabel = null,
  onClearStep,
  title = "Tracker proyek",
  rowActions,
}: {
  ideas: IdeaSummary[];
  title?: string;
  /** Tombol per baris (mis. Edit / Hapus) — kolom "Aksi" muncul bila diisi. */
  rowActions?: (idea: IdeaSummary) => ReactNode;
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
        <h2 id="tracker-heading" className="text-base font-bold">
          {title}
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
        <div className="-mx-5 min-w-0 overflow-x-auto px-5">
          <table className={`dtable w-full ${rowActions ? "min-w-[880px]" : "min-w-[800px]"} border-collapse text-left text-sm`}>
            <thead>
              <tr className="border-b border-border">
                <th className="px-3 py-2.5">Proyek</th>
                <th className="px-3 py-2.5">PIC</th>
                <th className="px-3 py-2.5">Tahap</th>
                <th className="px-3 py-2.5">Progress</th>
                <th className="px-3 py-2.5">Update terakhir</th>
                <th className="px-3 py-2.5">Prioritas</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">RAG</th>
                {rowActions ? <th className="px-3 py-2.5 text-right">Aksi</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((idea) => {
                const progress = progressValue(idea);
                const lastOn = lastUpdateOn(idea.workplan);
                return (
                  <tr key={idea.id} className="border-b border-border align-top">
                    <td className="px-3 py-2.5">
                      <Link href={`/bdpm/proyek/${idea.id}`} className="link font-semibold break-words">
                        {idea.title}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5"><PicChips value={picLabel(idea)} empty="—" /></td>
                    <td className="px-3 py-2.5"><StageBadge stage={idea.currentStage} /></td>
                    <td className="px-3 py-2.5">
                      <span className="block min-w-[120px]"><ProgressBar value={progress} empty="—" /></span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {lastOn ? (
                        <>
                          {formatTanggalId(lastOn)}
                          <span className="block text-xs text-muted-foreground">{relativeDays(lastOn, today)}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Belum ada</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{idea.priority ? PRIORITY_LABELS[idea.priority] : "—"}</td>
                    <td className="px-3 py-2.5">
                      <span className="flex flex-wrap items-center gap-1">
                        {STATUS_LABELS[idea.status]}
                        {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
                        {isStale(idea, today) ? (
                          <span className="badge badge-proses" title="Tidak ada update progres lebih dari 7 hari">Follow-up</span>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">{idea.rag ? <RagBadge rag={idea.rag} /> : "—"}</td>
                    {rowActions ? (
                      <td className="px-3 py-2.5">
                        <span className="flex items-start justify-end gap-1.5">{rowActions(idea)}</span>
                      </td>
                    ) : null}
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
