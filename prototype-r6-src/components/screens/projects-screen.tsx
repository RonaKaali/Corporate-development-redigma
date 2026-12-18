"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageFrame } from "@/components/shell";
import { DbGate, Field, LateBadge, PrdBadge, ProgressBar, RagBadge, StageBadge, formatDate } from "@/components/ui";
import { EmptyState } from "@/components/screen-state";
import {
  PRD_STATUS_LABELS,
  STAGE_LABELS,
  FLOW_STAGES,
  stageTitle,
  activePhase,
  daysLeft,
  filterProjects,
  isLate,
  memberName,
  prdStatusOf,
  progressPct,
  stageMatchesGate,
} from "@/lib/rd/domain";
import { CATEGORIES, PRD_STATUS_ORDER } from "@/lib/rd/config";
import type { Db, PrdStatus } from "@/lib/rd/types";
import type { GateFilter } from "@/lib/rd/domain";
import { PIPELINE_META, parsePipelineStage } from "@/lib/rd/pipeline";

export function ProjectsScreen() {
  const router = useRouter();

  return (
    <PageFrame
      title="Proyek"
      actions={
        <Link href="/projects/new/" className="chip">
          + Ide baru
        </Link>
      }
    >
      <DbGate rows={5}>{(db) => <ProjectsList db={db} router={router} />}</DbGate>
    </PageFrame>
  );
}

interface ProjectsListProps {
  db: Db;
  router: ReturnType<typeof useRouter>;
}

const GATE_FILTER_OPTIONS: { value: GateFilter; label: string }[] = [
  { value: "semua", label: "Semua langkah" },
  ...FLOW_STAGES.map((st) => ({ value: st as GateFilter, label: stageTitle(st) })),
  { value: "selesai", label: STAGE_LABELS["selesai"] },
  { value: "tidak_dilanjutkan", label: STAGE_LABELS["tidak_dilanjutkan"] },
];

function ProjectsList({ db, router }: ProjectsListProps) {
  const searchParams = useSearchParams();
  const pipeline = parsePipelineStage(searchParams.get("tahap"));
  const pipelineMeta = pipeline ? PIPELINE_META[pipeline] : null;

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [prdStatus, setPrdStatus] = useState<PrdStatus | "">("");
  const [gate, setGate] = useState<GateFilter>("semua");
  const [archived, setArchived] = useState(false);

  const now = new Date();

  const isFiltered = q !== "" || category !== "" || prdStatus !== "" || gate !== "semua" || archived || !!pipeline;

  const handleResetFilters = () => {
    setQ("");
    setCategory("");
    setPrdStatus("");
    setGate("semua");
    setArchived(false);
    if (pipeline) router.push("/projects/");
  };

  const list = filterProjects(db, { q, category, prdStatus, gate, archived, pipeline });

  const activeProjectsCount = db.projects.filter((p) => !p.archived).length;
  const archivedProjectsCount = db.projects.filter((p) => p.archived).length;

  if (db.projects.length === 0) {
    return (
      <EmptyState
        title="Belum ada ide"
        description="Mulai dari Ide baru untuk mengajukan ide pertama."
        action="Mulai dari Ide baru"
        onAction={() => router.push("/projects/new/")}
        icon={
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4 min-w-0">
      <div className="ocard min-w-0 flex flex-col gap-4">
        {pipelineMeta ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip bg-primary text-primary-foreground font-medium">
              {pipelineMeta.n} {pipelineMeta.label}
            </span>
            <Link href="/projects/" className="text-sm font-semibold text-primary hover:underline">
              Hapus filter tahap
            </Link>
          </div>
        ) : null}
        <div className="flex flex-col gap-1 min-w-0">
          <label htmlFor="search-input" className="field-label">
            Cari proyek
          </label>
          <input
            id="search-input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama proyek atau PIC"
            className="field-input"
          />
        </div>

        <div className="grid gap-3 md:grid-cols-3 min-w-0">
          <Field label="Kategori" id="filter-category">
            <select
              id="filter-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="field-input"
            >
              <option value="">Semua kategori</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Status PRD" id="filter-prd">
            <select
              id="filter-prd"
              value={prdStatus}
              onChange={(e) => setPrdStatus(e.target.value as PrdStatus | "")}
              className="field-input"
            >
              <option value="">Semua status</option>
              {PRD_STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  {PRD_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Langkah" id="filter-gate">
            <select
              id="filter-gate"
              value={gate}
              onChange={(e) => setGate(e.target.value as GateFilter)}
              className="field-input"
            >
              {GATE_FILTER_OPTIONS.map((opt) => {
                const count = db.projects.filter(
                  (p) => !p.archived && stageMatchesGate(p.stage, opt.value)
                ).length;
                return (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({count})
                  </option>
                );
              })}
            </select>
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border">
          {pipelineMeta ? (
            <p className="text-xs text-muted-foreground">
              Menampilkan semua proyek di tahap ini, termasuk yang diarsipkan.
            </p>
          ) : (
          <div className="chip-row">
            <button
              type="button"
              className="chip"
              aria-pressed={!archived}
              onClick={() => setArchived(false)}
            >
              Aktif ({activeProjectsCount})
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={archived}
              onClick={() => setArchived(true)}
            >
              Arsip ({archivedProjectsCount})
            </button>
          </div>
          )}

          {isFiltered && (
            <button type="button" className="link text-sm" onClick={handleResetFilters}>
              Hapus filter
            </button>
          )}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">{list.length} proyek</p>

      {list.length === 0 ? (
        archived && db.projects.some((p) => p.archived) ? (
          <EmptyState
            title="Arsip masih kosong"
            description="Proyek selesai atau tidak dilanjutkan bisa diarsipkan dari halaman detailnya."
            action="Lihat proyek aktif"
            onAction={() => setArchived(false)}
            icon={
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <polyline points="21 8 21 21 3 21 3 8" />
                <rect x="1" y="3" width="22" height="5" />
                <line x1="10" y1="12" x2="14" y2="12" />
              </svg>
            }
          />
        ) : (
          <EmptyState
            title="Tidak ada proyek yang cocok"
            description="Ubah kata kunci atau filter."
            action="Hapus filter"
            onAction={handleResetFilters}
            icon={
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            }
          />
        )
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 min-w-0">
          {list.map((p) => {
            const dLeft = daysLeft(p, now);
            const late = isLate(p, now);
            const actPhase = activePhase(p);
            const hasStarted = ["pengerjaan", "selesai"].includes(p.stage);

            return (
              <Link
                key={p.id}
                href={`/projects/${p.id}/`}
                className="ocard block hover:border-primary transition-colors flex flex-col justify-between gap-4 min-w-0"
              >
                <div className="flex flex-col gap-2 min-w-0">
                  <h3 className="font-bold break-words line-clamp-2 text-base leading-snug">
                    {p.title}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate">
                    {p.category} · PIC {memberName(db, p.picId)}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <StageBadge stage={p.stage} />
                    <PrdBadge status={prdStatusOf(p)} />
                    <RagBadge rag={p.rag} />
                    <LateBadge late={late} />
                    {p.archived && <span className="badge badge-kirim">Arsip</span>}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-border text-xs min-w-0">
                  {hasStarted ? (
                    <div className="flex flex-col gap-1 min-w-0">
                      <ProgressBar value={progressPct(p)} label="Progress proyek" />
                      <p className="text-muted-foreground truncate">
                        {actPhase ? `Phase: ${actPhase.title}` : p.stage === "selesai" ? "Semua phase selesai" : p.stage === "perencanaan" ? "Perencanaan phase" : "Siap ditutup"}
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">{p.stage === "perencanaan" ? `Perencanaan: ${p.tasks.length} tugas` : "Belum masuk pelaksanaan"}</p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 text-muted-foreground min-w-0">
                    <span className="truncate">Target {formatDate(p.targetDate)}</span>
                    {!["selesai", "tidak_dilanjutkan"].includes(p.stage) && (
                      <span className={`font-medium tabular-nums shrink-0 ${late ? "text-danger" : ""}`}>
                        {late ? `Lewat ${Math.abs(dLeft)} hari` : `Sisa ${dLeft} hari`}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
