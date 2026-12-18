"use client";

import Link from "next/link";
import type { Project } from "@/lib/rd/types";
import { pipelineStats } from "@/lib/rd/pipeline";

export function PipelineArrows({ projects }: { projects: readonly Project[] }) {
  const stats = pipelineStats(projects);

  const excludedParts: string[] = [];
  if (stats.noGo > 0) excludedParts.push(`${stats.noGo} no-go`);
  if (stats.ditunda > 0) excludedParts.push(`${stats.ditunda} ditunda`);

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <style>{`
        .pipeline-track {
          display: flex;
          flex-wrap: nowrap;
          overflow-x: auto;
          overscroll-behavior-x: contain;
          -webkit-overflow-scrolling: touch;
          gap: 0;
          padding: 4px 2px 6px;
          margin: 0 -2px;
        }
        .pipeline-item {
          flex: 1 1 0;
          min-width: 4.6rem;
          list-style: none;
        }
        .pipeline-link {
          display: block;
          height: 100%;
          border-radius: 4px;
          text-decoration: none;
          color: inherit;
        }
        .pipeline-link:focus-visible {
          outline: 2px solid var(--ring, #07569d);
          outline-offset: 2px;
        }
        .pipeline-chevron {
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: 5px;
          min-height: 56px;
          padding: 6px 12px 6px 17px;
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%);
        }
        .pipeline-item:first-child .pipeline-chevron {
          clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%);
          padding-left: 10px;
          border-radius: 8px 0 0 8px;
        }
        .pipeline-item:last-child .pipeline-chevron {
          border-radius: 0 8px 8px 0;
        }
        .pipeline-item + .pipeline-item {
          margin-left: -12px;
        }
        .pipeline-yellow .pipeline-chevron {
          background: #ffc700;
          color: #0f172a;
        }
        .pipeline-red .pipeline-chevron {
          background: #dc2626;
          color: #ffffff;
        }
        .pipeline-main {
          display: flex;
          min-width: 0;
          flex-direction: column;
          justify-content: center;
          gap: 1px;
        }
        .pipeline-item:first-child { flex-grow: 1.4; }
        .pipeline-ide {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          align-self: stretch;
          padding-right: 5px;
          border-right: 1px solid rgba(15, 23, 42, 0.25);
          line-height: 1.1;
        }
        .pipeline-ide-label {
          font-size: 0.58rem;
          font-weight: 700;
          white-space: nowrap;
        }
        .pipeline-ide-count {
          font-size: 1.05rem;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
        }
        .pipeline-kicker {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 0.3rem;
          font-weight: 800;
          line-height: 1.1;
        }
        .pipeline-num {
          font-size: 0.65rem;
          font-weight: 800;
          opacity: 0.85;
        }
        .pipeline-count-row {
          display: flex;
          align-items: center;
          gap: 0.3rem;
        }
        .pipeline-count {
          font-size: 1.2rem;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          line-height: 1;
        }
        .pipeline-label {
          font-size: 0.62rem;
          font-weight: 700;
          line-height: 1.15;
          white-space: nowrap;
        }
        .pipeline-label-full { display: none; }
        .pipeline-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 1.05rem;
          height: 1.05rem;
          padding: 0 4px;
          border-radius: 999px;
          font-size: 0.6rem;
          font-weight: 800;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .pipeline-yellow .pipeline-badge {
          background: #dc2626;
          color: #ffffff;
        }
        .pipeline-red .pipeline-badge {
          background: #ffffff;
          color: #b91c1c;
        }
        @media (min-width: 640px) {
          .pipeline-item { min-width: 0; }
          .pipeline-kicker { flex-direction: row; align-items: baseline; }
          .pipeline-chevron { min-height: 64px; padding: 8px 28px 8px 32px; }
          .pipeline-item:first-child .pipeline-chevron { padding-left: 16px; }
          .pipeline-label-full { display: inline; }
          .pipeline-label-short { display: none; }
          .pipeline-label { font-size: 0.8rem; }
          .pipeline-count { font-size: 1.5rem; }
          .pipeline-num { font-size: 0.8rem; }
          .pipeline-chevron { gap: 12px; }
          .pipeline-ide { padding-right: 12px; }
          .pipeline-ide-label { font-size: 0.72rem; }
          .pipeline-ide-br { display: none; }
          .pipeline-ide-count { font-size: 1.3rem; }
          .pipeline-item:first-child { flex-grow: 1.35; }
        }
      `}</style>

      <nav aria-label="Tahap pipeline">
        <ol className="pipeline-track">
          {stats.stages.map((s, idx) => {
            const tone = idx % 2 === 0 ? "pipeline-yellow" : "pipeline-red";
            const alertBit =
              s.alertCount > 0
                ? `, ${s.alertCount} peringatan RAG merah atau eskalasi terbuka`
                : "";
            const ariaLabel = `${s.n} ${s.label}, ${s.count} proyek${alertBit}`;
            return (
              <li key={s.stage} className={`pipeline-item ${tone}`}>
                <Link href={s.href} className="pipeline-link" aria-label={idx === 0 ? `${ariaLabel}. Ide masuk ${stats.ideMasuk}, semua ide yang pernah diajukan` : ariaLabel}>
                  <span className="pipeline-chevron">
                    {idx === 0 ? (
                      <span className="pipeline-ide" data-testid="ide-masuk">
                        <span className="pipeline-ide-label">
                          Ide <br className="pipeline-ide-br" />
                          masuk
                        </span>
                        <span className="pipeline-ide-count">{stats.ideMasuk}</span>
                      </span>
                    ) : null}
                    <span className="pipeline-main">
                    <span className="pipeline-kicker">
                      <span className="pipeline-num">{s.n}</span>
                      <span className="pipeline-label">
                        <span className="pipeline-label-short">{s.shortLabel}</span>
                        <span className="pipeline-label-full">{s.label}</span>
                      </span>
                    </span>
                    <span className="pipeline-count-row">
                      <span className="pipeline-count">{s.count}</span>
                      {s.alertCount > 0 ? (
                        <span className="pipeline-badge" aria-hidden="true">
                          {s.alertCount}
                        </span>
                      ) : null}
                    </span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      {excludedParts.length > 0 ? (
        <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
          Tidak dihitung di panah: {excludedParts.join(", ")}.
        </p>
      ) : null}
    </div>
  );
}
