"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageFrame } from "@/components/shell";
import { DbGate, LateBadge, ProgressBar, formatDateTime, formatDate, Section } from "@/components/ui";
import { EmptyState } from "@/components/screen-state";
import { PipelineArrows } from "@/components/pipeline-arrows";
import { dashboardStats, stageTitle, memberName, todayStr, PRD_STATUS_LABELS } from "@/lib/rd/domain";
import type { Db, ProgressUpdate, Project, PrdStatus } from "@/lib/rd/types";

type Tab = "berjalan" | "update" | "sebaran";

export function DashboardScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("berjalan");
  const now = new Date();

  return (
    <PageFrame
      title="Dasbor"
      actions={<span className="text-[11px] leading-tight text-muted-foreground lg:text-xs">{formatDate(todayStr(now))}</span>}
    >
      <DbGate rows={4}>
        {(db: Db) => {
          const nonArchived = db.projects.filter((p) => !p.archived);
          const arrows = <PipelineArrows projects={db.projects} />;
          if (nonArchived.length === 0) {
            return (
              <div className="flex flex-col gap-3 pb-6 min-w-0">
                {arrows}
                <EmptyState
                  title="Belum ada ide"
                  description="Mulai dari Ide baru untuk mengajukan ide pertama."
                  action="Mulai dari Ide baru"
                  onAction={() => router.push("/projects/new/")}
                  icon={
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  }
                />
              </div>
            );
          }

          const s = dashboardStats(db, now);

          return (
            <div className="flex flex-col gap-3 pb-6 min-w-0">
              {arrows}
              {/* 1. Summary row */}
              <div className="grid grid-cols-4 gap-2 lg:gap-3">
                <div className="ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3">
                  <span className="text-[11px] leading-tight text-muted-foreground lg:text-xs">Proyek aktif</span>
                  <span className="text-xl font-extrabold lg:text-2xl">{s.active}</span>
                </div>
                <div className="ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3">
                  <span className="text-[11px] leading-tight text-muted-foreground lg:text-xs">Selesai</span>
                  <span className="text-xl font-extrabold lg:text-2xl">{s.done}</span>
                </div>
                <div className="ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3">
                  <span className="text-[11px] leading-tight text-muted-foreground lg:text-xs">Terlambat</span>
                  <span className={`text-xl font-extrabold lg:text-2xl ${s.late > 0 ? "text-danger" : ""}`}>{s.late}</span>
                </div>
                <div className="ocard flex flex-col justify-between !gap-0 !p-2 lg:!p-3">
                  <span className="text-[11px] leading-tight text-muted-foreground lg:text-xs">Rata-rata progress</span>
                  <span className="text-xl font-extrabold lg:text-2xl">{s.avgProgress}%</span>
                </div>
              </div>

              {/* Mobile tab toggles (<lg) */}
              <div className="flex gap-2 lg:hidden">
                <button
                  type="button"
                  aria-pressed={tab === "berjalan"}
                  className={`chip ${tab === "berjalan" ? "bg-primary text-primary-foreground font-medium" : ""}`}
                  onClick={() => setTab("berjalan")}
                >
                  Berjalan ({s.running.length})
                </button>
                <button
                  type="button"
                  aria-pressed={tab === "update"}
                  className={`chip ${tab === "update" ? "bg-primary text-primary-foreground font-medium" : ""}`}
                  onClick={() => setTab("update")}
                >
                  Update ({s.timeline.length})
                </button>
                <button
                  type="button"
                  aria-pressed={tab === "sebaran"}
                  className={`chip ${tab === "sebaran" ? "bg-primary text-primary-foreground font-medium" : ""}`}
                  onClick={() => setTab("sebaran")}
                >
                  Sebaran
                </button>
              </div>

              {/* Desktop layout: 3 columns (2 cols left, 1 col right) */}
              <div className="hidden lg:grid lg:grid-cols-3 gap-3">
                {/* Left 2 columns: Running projects + 2-col sub-cards */}
                <div className="lg:col-span-2 flex flex-col gap-3">
                  <Section
                    title="Proyek berjalan"
                    actions={
                      <Link href="/projects/" className="text-xs font-semibold text-primary hover:underline">
                        Lihat semua
                      </Link>
                    }
                  >
                    {s.running.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-2">Belum ada proyek yang sedang dikerjakan.</p>
                    ) : (
                      <div className="flex flex-col divide-y divide-border">
                        {s.running.slice(0, 5).map((item) => (
                          <div key={item.project.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <Link href={`/projects/${item.project.id}/`} className="block truncate text-sm font-semibold text-primary hover:underline">
                                {item.project.title}
                              </Link>
                              <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground flex-wrap">
                                <span>{item.phaseTitle || stageTitle(item.project.stage)}</span>
                                <span>·</span>
                                <span>{item.daysLeft >= 0 ? `Sisa ${item.daysLeft} hari` : `Lewat ${-item.daysLeft} hari`}</span>
                                <LateBadge late={item.late} />
                              </div>
                            </div>
                            <div className="w-28 shrink-0 hidden sm:block">
                              <ProgressBar value={item.progress} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Section>

                  {/* 2-column sub-card grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <Section title="Status PRD">
                      <div className="flex flex-col gap-2 mt-1">
                        {s.byPrdStatus.map((st: { status: PrdStatus; count: number }) => {
                          const maxCount = Math.max(1, ...s.byPrdStatus.map((x: { count: number }) => x.count));
                          const pct = Math.round((st.count / maxCount) * 100);
                          return (
                            <div key={st.status} className="flex flex-col gap-0.5 text-xs">
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">{PRD_STATUS_LABELS[st.status]}</span>
                                <span className="font-medium">{st.count}</span>
                              </div>
                              <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Section>

                    <Section title="Progress per kategori">
                      <div className="flex flex-col gap-2.5 mt-1">
                        {s.byCategory.map((cat: { category: string; count: number; avgProgress: number }) => (
                          <div key={cat.category} className="flex flex-col gap-1 text-xs">
                            <div className="flex justify-between items-center">
                              <span className="font-medium truncate max-w-[140px]" title={cat.category}>
                                {cat.category} ({cat.count})
                              </span>
                            </div>
                            <ProgressBar value={cat.avgProgress} />
                          </div>
                        ))}
                      </div>
                    </Section>
                  </div>
                </div>

                {/* Right column: Recent updates timeline */}
                <div className="flex flex-col gap-3">
                  <Section
                    title="Update harian terbaru"
                    actions={
                      <Link href="/reports/" className="text-xs font-semibold text-primary hover:underline">
                        Lihat laporan
                      </Link>
                    }
                  >
                    {s.timeline.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-2">Belum ada update harian.</p>
                    ) : (
                      <div className="flex flex-col divide-y divide-border">
                        {s.timeline.slice(0, 5).map((tItem: { project: Project; update: ProgressUpdate }) => (
                          <div key={tItem.update.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1 min-w-0">
                            <Link href={`/projects/${tItem.project.id}/`} className="block truncate text-xs font-semibold text-primary hover:underline">
                              {tItem.project.title}
                            </Link>
                            <p className="text-xs text-foreground line-clamp-2 break-words whitespace-pre-wrap">
                              {tItem.update.body}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {memberName(db, tItem.update.authorId)} · {formatDateTime(tItem.update.at)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </Section>
                </div>
              </div>

              {/* Mobile panels (<lg) based on tab state */}
              <div className="flex flex-col gap-3 lg:hidden">
                {tab === "berjalan" && (
                  <Section
                    title="Proyek berjalan"
                    actions={
                      <Link href="/projects/" className="text-xs font-semibold text-primary hover:underline">
                        Lihat semua
                      </Link>
                    }
                  >
                    {s.running.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-2">Belum ada proyek yang sedang dikerjakan.</p>
                    ) : (
                      <div className="flex flex-col divide-y divide-border">
                        {s.running.slice(0, 3).map((item) => (
                          <div key={item.project.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1.5 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <Link href={`/projects/${item.project.id}/`} className="block truncate text-sm font-semibold text-primary hover:underline">
                                {item.project.title}
                              </Link>
                              <LateBadge late={item.late} />
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span>{item.phaseTitle || stageTitle(item.project.stage)}</span>
                              <span>·</span>
                              <span>{item.daysLeft >= 0 ? `Sisa ${item.daysLeft} hari` : `Lewat ${-item.daysLeft} hari`}</span>
                            </div>
                            <ProgressBar value={item.progress} />
                          </div>
                        ))}
                      </div>
                    )}
                  </Section>
                )}

                {tab === "update" && (
                  <Section
                    title="Update harian terbaru"
                    actions={
                      <Link href="/reports/" className="text-xs font-semibold text-primary hover:underline">
                        Lihat laporan
                      </Link>
                    }
                  >
                    {s.timeline.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-2">Belum ada update harian.</p>
                    ) : (
                      <div className="flex flex-col divide-y divide-border">
                        {s.timeline.slice(0, 3).map((tItem: { project: Project; update: ProgressUpdate }) => (
                          <div key={tItem.update.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-1 min-w-0">
                            <Link href={`/projects/${tItem.project.id}/`} className="block truncate text-xs font-semibold text-primary hover:underline">
                              {tItem.project.title}
                            </Link>
                            <p className="text-xs text-foreground line-clamp-2 break-words whitespace-pre-wrap">
                              {tItem.update.body}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {memberName(db, tItem.update.authorId)} · {formatDateTime(tItem.update.at)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </Section>
                )}

                {tab === "sebaran" && (
                  <div className="flex flex-col gap-3">
                    <Section title="Status PRD">
                      <div className="flex flex-wrap gap-2 mt-1">
                        {s.byPrdStatus.map((st: { status: PrdStatus; count: number }) => (
                          <span key={st.status} className="chip text-xs">
                            {PRD_STATUS_LABELS[st.status]}: <strong className="ml-1">{st.count}</strong>
                          </span>
                        ))}
                      </div>
                    </Section>
                    <Section title="Progress per kategori">
                      <div className="flex flex-col gap-2.5 mt-1">
                        {s.byCategory.map((cat: { category: string; count: number; avgProgress: number }) => (
                          <div key={cat.category} className="flex flex-col gap-1 text-xs">
                            <div className="flex justify-between items-center">
                              <span className="font-medium truncate" title={cat.category}>
                                {cat.category} ({cat.count})
                              </span>
                            </div>
                            <ProgressBar value={cat.avgProgress} />
                          </div>
                        ))}
                      </div>
                    </Section>
                  </div>
                )}
              </div>
            </div>
          );
        }}
      </DbGate>
    </PageFrame>
  );
}
