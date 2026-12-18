"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BdpmPage, useLoad, LoadView, StageBadge, RagBadge } from "@/components/bdpm/common";
import { EmptyState } from "@/components/bdpm/screen-state";
import { DashboardCostRollup } from "@/components/bdpm/cost-rollup";
import { getBdpmApi } from "@/lib/bdpm/source";
import type { DashboardResponse, IdeaSummary } from "@/lib/bdpm/types";
import { BOARD_STAGES, stageTitle, STATUS_LABELS } from "@/lib/bdpm/labels";

export function DashboardScreen() {
  const api = getBdpmApi();
  const loadState = useLoad(() => api.dashboard(), "dashboard");
  const router = useRouter();

  return (
    <BdpmPage title="BD/PM Tracker">
      <LoadView state={loadState.state} reload={loadState.reload}>
        {(data: DashboardResponse) => (
          <div className="flex flex-col gap-4 min-w-0">
            {/* Summary grids */}
            <div className="grid gap-3 md:grid-cols-3 min-w-0">
              {/* Status */}
              <div className="ocard flex flex-col gap-2 min-w-0">
                <h2 className="text-sm font-bold">Status Ide</h2>
                <div className="flex flex-col gap-1 text-sm">
                  <div className="flex justify-between">
                    <span>Aktif</span>
                    <span className="font-bold">{data.byStatus.aktif}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tidak Dilanjutkan</span>
                    <span className="font-bold">{data.byStatus.tidak_dilanjutkan}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Selesai</span>
                    <span className="font-bold">{data.byStatus.selesai}</span>
                  </div>
                </div>
              </div>

              {/* RAG */}
              <div className="ocard flex flex-col gap-2 min-w-0">
                <h2 className="text-sm font-bold">Kondisi (RAG)</h2>
                <div className="flex flex-col gap-1 text-sm">
                  <div className="flex justify-between">
                    <span>Hijau</span>
                    <span className="font-bold">{data.byRag.hijau}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Kuning</span>
                    <span className="font-bold">{data.byRag.kuning}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Merah</span>
                    <span className="font-bold">{data.byRag.merah}</span>
                  </div>
                </div>
              </div>

              {/* Stage */}
              <div className="ocard flex flex-col gap-2 min-w-0">
                <h2 className="text-sm font-bold">Tahapan</h2>
                <div className="flex flex-col gap-1 text-sm">
                  {[...BOARD_STAGES, "selesai" as const, "tidak_dilanjutkan" as const].map((st) => {
                    const count = data.byStage[st] ?? 0;
                    if (count === 0) return null;
                    return (
                      <div key={st} className="flex justify-between">
                        <span>{stageTitle(st)}</span>
                        <span className="font-bold">{count}</span>
                      </div>
                    );
                  })}
                  {Object.values(data.byStage).every((v) => v === 0) && (
                    <span className="text-muted-foreground text-xs">Belum ada</span>
                  )}
                </div>
              </div>
            </div>

            <DashboardCostRollup rows={data.monthlyCost} />

            {/* Semua ide list */}
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">Semua Ide</h2>
                <Link href="/bdpm/ide/baru" className="chip text-xs">
                  + Ide baru
                </Link>
              </div>

              {data.ideas.length === 0 ? (
                <EmptyState
                  title="Belum ada ide"
                  description="Catat ide pertama dari hasil obrolan dengan pengusul."
                  action="Catat ide baru"
                  onAction={() => router.push("/bdpm/ide/baru")}
                  icon={
                    <svg
                      className="w-8 h-8 text-muted-foreground"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
                      />
                    </svg>
                  }
                />
              ) : (
                <div className="flex flex-col gap-2 min-w-0">
                  {data.ideas.map((idea: IdeaSummary) => (
                    <Link
                      key={idea.id}
                      href={`/bdpm/ide/${idea.id}`}
                      className="ocard flex flex-col gap-2 hover:bg-muted/50 transition-colors min-w-0"
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <span className="font-bold break-words text-base">{idea.title}</span>
                        <span className="text-xs text-muted-foreground break-words">
                          Pengusul: {idea.proposerName}
                        </span>
                      </div>
                      <div className="chip-row flex flex-wrap gap-1 items-center">
                        <StageBadge stage={idea.currentStage} />
                        <RagBadge rag={idea.rag} />
                        <span className="text-xs text-muted-foreground ml-auto">
                          {STATUS_LABELS[idea.status]}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </LoadView>
    </BdpmPage>
  );
}
