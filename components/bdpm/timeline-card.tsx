"use client";

import { useState } from "react";
import Link from "next/link";
import { ChartIcon, PicChips } from "@/components/bdpm/ui-bits";
import { buildTimeline } from "@/lib/bdpm/ops";
import { formatTanggalId, progressValue } from "@/lib/bdpm/tracker";
import { daysBetween } from "@/lib/bdpm/workplan";
import type { IdeaSummary } from "@/lib/bdpm/types";

/** Tanggal pendek tanpa tahun: "24 Nov". */
function shortDate(d: string | null | undefined): string {
  const full = formatTanggalId(d);
  return full === "—" ? full : full.split(" ").slice(0, 2).join(" ");
}

const TONE = {
  jalan: { track: "bg-sky-100", fill: "bg-[#07569D]", text: "text-[#07569D]", label: "Berjalan" },
  telat: { track: "bg-red-100", fill: "bg-red-500", text: "text-red-600", label: "Lewat target" },
  hold: { track: "bg-slate-200", fill: "bg-slate-400", text: "text-slate-500", label: "Hold" },
  selesai: { track: "bg-emerald-100", fill: "bg-emerald-500", text: "text-emerald-700", label: "Selesai" },
} as const;

/**
 * Timeline proyek (Gantt sederhana): sumbu bulan & minggu, garis hari ini,
 * batang mulai→target dengan isi solid = progress, label tanggal & status jelas.
 */
export function TimelineCard({ ideas, today }: { ideas: IdeaSummary[]; today: string }) {
  const [hideDone, setHideDone] = useState(false);
  const shown = hideDone ? ideas.filter((i) => i.status !== "selesai") : ideas;
  const t = buildTimeline(shown, today);

  return (
    <section className="ocard min-w-0" aria-labelledby="timeline">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="timeline" className="flex items-center gap-2 text-base font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-50 text-amber-600"><ChartIcon className="h-4 w-4" /></span>
          Timeline proyek
        </h2>
        <span className="flex flex-wrap items-center gap-2">
          {t ? <span className="text-xs text-muted-foreground">{formatTanggalId(t.start)} – {formatTanggalId(t.end)}</span> : null}
          <button type="button" className="chip text-xs" aria-pressed={hideDone} onClick={() => setHideDone(!hideDone)}>
            {hideDone ? "✓ " : ""}Sembunyikan yang selesai
          </button>
        </span>
      </div>

      {!t ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Isi tanggal mulai & target di proyek untuk melihat timeline.</p>
      ) : (
        <div className="-mx-5 mt-3 overflow-x-auto px-5">
          <div className="min-w-[760px]">
            {/* Sumbu tanggal */}
            <div className="grid grid-cols-[220px_1fr] gap-4">
              <div className="flex items-end pb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Proyek</div>
              <div className="relative h-11 border-b border-slate-200">
                {t.months.map((m) => (
                  <span key={m.date} className="absolute top-0 border-l-2 border-slate-300 pl-1.5 text-xs font-bold text-slate-700" style={{ left: `${m.pct}%` }}>
                    {m.label}
                  </span>
                ))}
                {t.weeks.map((w) => (
                  <span key={w.date} className="absolute bottom-1 -translate-x-1/2 text-[10px] text-slate-400" style={{ left: `${w.pct}%` }}>
                    {w.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Baris proyek */}
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-[236px] right-0" aria-hidden>
                {t.weeks.map((w) => (
                  <span key={w.date} className="absolute inset-y-0 w-px bg-slate-100" style={{ left: `${w.pct}%` }} />
                ))}
                {t.months.map((m) => (
                  <span key={m.date} className="absolute inset-y-0 w-px bg-slate-300" style={{ left: `${m.pct}%` }} />
                ))}
                {t.todayPct != null ? (
                  <span className="absolute inset-y-0 z-10 w-0.5 bg-[#FEC701]" style={{ left: `${t.todayPct}%` }}>
                    <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-[#FEC701] px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow">
                      Hari ini · {shortDate(today)}
                    </span>
                  </span>
                ) : null}
              </div>

              {t.rows.map(({ idea, left, width, late }) => {
                const p = progressValue(idea);
                const key = idea.status === "selesai" ? "selesai" : idea.onHold ? "hold" : late ? "telat" : "jalan";
                const tone = TONE[key];
                const lateDays = late ? -daysBetween(today, idea.targetOn!) : 0;
                const daysLeft = daysBetween(today, idea.targetOn!);
                const note =
                  key === "selesai" ? "Selesai" : key === "hold" ? "Hold" : late ? `Telat ${lateDays} hari` : daysLeft === 0 ? "Target hari ini" : `${daysLeft} hari lagi`;
                return (
                  <div key={idea.id} className="grid grid-cols-[220px_1fr] items-center gap-4 border-b border-slate-100 py-2.5 last:border-b-0">
                    <div className="min-w-0">
                      <Link href={`/bdpm/proyek/${idea.id}`} className="link block truncate text-sm" title={idea.title}>{idea.title}</Link>
                      <span className="mt-0.5 flex items-center gap-2">
                        <PicChips value={idea.picName} empty="—" />
                        <span className={`text-[11px] font-semibold ${tone.text}`}>{note}</span>
                      </span>
                    </div>
                    <div className="relative h-9">
                      <div
                        className={`absolute top-1.5 h-6 overflow-hidden rounded-lg ${tone.track} ${late ? "ring-2 ring-red-400" : ""}`}
                        style={{ left: `${left}%`, width: `${width}%` }}
                        title={`${idea.title}: ${formatTanggalId(idea.startsOn)} → ${formatTanggalId(idea.targetOn)}${p != null ? ` · progress ${p}%` : ""}`}
                      >
                        <div className={`h-full ${tone.fill}`} style={{ width: `${p ?? 0}%` }} />
                        {p != null ? (
                          <span className={`absolute inset-y-0 left-2 flex items-center text-[11px] font-bold ${p >= 18 ? "text-white" : "text-slate-700"}`}>{p}%</span>
                        ) : null}
                      </div>
                      <span
                        className="absolute top-0 -translate-x-full pr-1 text-[10px] font-medium text-slate-500"
                        style={{ left: `${left}%` }}
                        aria-hidden
                      >
                        {left > 6 ? shortDate(idea.startsOn) : ""}
                      </span>
                      <span className={`absolute top-2 whitespace-nowrap pl-2 text-[11px] font-semibold ${tone.text}`} style={{ left: `${Math.min(left + width, 100)}%` }}>
                        ⚑ {shortDate(idea.targetOn)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            {Object.values(TONE).map((v) => (
              <span key={v.label} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-5 overflow-hidden rounded ${v.track}`}><span className={`block h-full w-1/2 ${v.fill}`} /></span>
                {v.label}
              </span>
            ))}
            <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-[#FEC701]" /> Hari ini</span>
            <span>Batang = tanggal mulai → target (⚑). Warna tua di dalam batang = progress.</span>
          </p>
        </div>
      )}
    </section>
  );
}
