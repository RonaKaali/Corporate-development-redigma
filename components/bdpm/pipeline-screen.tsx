"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BdpmPage, useLoad, LoadView, RagBadge } from "@/components/bdpm/common";
import { EmptyState } from "@/components/bdpm/screen-state";
import { getBdpmApi } from "@/lib/bdpm/source";
import type { Stage } from "@/lib/bdpm/types";
import { BOARD_STAGES, stageTitle } from "@/lib/bdpm/labels";

export function PipelineScreen() {
  const api = getBdpmApi();
  const loadState = useLoad(() => api.listIdeas(), "pipeline-ideas");
  const router = useRouter();

  const allColumns: Array<Stage | "selesai" | "tidak_dilanjutkan"> = [...BOARD_STAGES, "selesai", "tidak_dilanjutkan"];

  return (
    <BdpmPage title="Pipeline">
      <LoadView state={loadState.state} reload={loadState.reload}>
        {({ ideas }) => {
          if (ideas.length === 0) {
            return (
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
            );
          }

          return (
            <div className="flex gap-3 overflow-x-auto pb-2 min-w-0">
              {allColumns.map((st) => {
                const colIdeas = ideas.filter((i) => i.currentStage === st);
                return (
                  <div
                    key={st}
                    className="w-64 shrink-0 flex flex-col gap-2 bg-muted/30 p-3 rounded-lg border border-border min-w-0"
                  >
                    <div className="flex items-center justify-between min-w-0">
                      <h2 className="text-sm font-bold truncate">{stageTitle(st)}</h2>
                      <span className="badge badge-proses text-xs">{colIdeas.length}</span>
                    </div>

                    <div className="flex flex-col gap-2 min-w-0 mt-1">
                      {colIdeas.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-2 text-center">Kosong</p>
                      ) : (
                        colIdeas.map((idea) => (
                          <Link
                            key={idea.id}
                            href={`/bdpm/ide/${idea.id}`}
                            className="ocard flex flex-col gap-2 hover:bg-card transition-colors min-w-0 p-3"
                          >
                            <span className="font-bold text-sm line-clamp-3 break-words">
                              {idea.title}
                            </span>
                            <span className="text-xs text-muted-foreground truncate">
                              {idea.proposerName}
                            </span>
                            <div className="flex items-center justify-between pt-1">
                              <RagBadge rag={idea.rag} />
                            </div>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
