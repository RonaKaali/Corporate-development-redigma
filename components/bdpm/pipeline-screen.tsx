"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BdpmPage, useLoad, LoadView } from "@/components/bdpm/common";
import { EmptyState } from "@/components/bdpm/screen-state";
import { DueChip, PicChips, ProgressBar, PlusIcon } from "@/components/bdpm/ui-bits";
import { getBdpmApi } from "@/lib/bdpm/source";
import type { IdeaSummary } from "@/lib/bdpm/types";
import { stageTitle } from "@/lib/bdpm/labels";
import { PROJECT_STEPS, filterTrackerIdeas, progressValue, trackerPicOptions } from "@/lib/bdpm/tracker";
import { isStale, stepIndexOf } from "@/lib/bdpm/ops";
import { currentStepIndex, normalizeWorkplan, todayWib } from "@/lib/bdpm/workplan";

/** Warna kolom per langkah (tint lembut ala kanban Super App). */
const COLUMN_TONE = [
  { column: "bg-sky-50/70 border-sky-100", dot: "bg-sky-500" },
  { column: "bg-indigo-50/70 border-indigo-100", dot: "bg-indigo-500" },
  { column: "bg-amber-50/70 border-amber-100", dot: "bg-amber-500" },
  { column: "bg-blue-50/70 border-blue-100", dot: "bg-[#07569D]" },
  { column: "bg-emerald-50/70 border-emerald-100", dot: "bg-emerald-500" },
];

function PipelineCard({ idea, today }: { idea: IdeaSummary; today: string }) {
  const wp = normalizeWorkplan(idea.workplan);
  const progress = progressValue(idea);
  const active = idea.status === "aktif";
  const stale = isStale(idea, today);
  const stepIdx = currentStepIndex(wp.steps);
  const done = idea.status === "selesai";

  return (
    <Link href={`/bdpm/proyek/${idea.id}`} className={`icard min-w-0 ${done ? "opacity-75" : ""}`}>
      <span className="text-sm font-semibold leading-snug text-slate-900 line-clamp-2 break-words">{idea.title}</span>
      <span className="flex flex-wrap gap-1">
        <span className={`badge ${done ? "badge-selesai" : "badge-netral"}`}>{stageTitle(idea.currentStage)}</span>
        {idea.onHold ? <span className="badge badge-masalah">Hold</span> : null}
        {stale ? <span className="badge badge-proses">Perlu update</span> : null}
        {idea.rag === "merah" ? <span className="badge badge-masalah">RAG Merah</span> : null}
        {idea.rag === "kuning" ? <span className="badge badge-proses">RAG Kuning</span> : null}
      </span>
      {wp.steps.length > 0 ? (
        <span className="text-[11.5px] text-slate-600 line-clamp-1">
          {stepIdx === -1 ? "✓ Semua langkah selesai" : `▶ ${stepIdx + 1}/${wp.steps.length} ${wp.steps[stepIdx].title}`}
        </span>
      ) : null}
      <span className="mt-0.5 flex items-center justify-between gap-2">
        <PicChips value={idea.picName} />
        <DueChip targetOn={idea.targetOn} today={today} active={active && !idea.onHold} />
      </span>
      {stepIndexOf(idea.currentStage) >= 2 || progress != null ? <ProgressBar value={progress} /> : null}
    </Link>
  );
}

export function PipelineScreen() {
  const api = getBdpmApi();
  const loadState = useLoad(() => api.listIdeas(), "pipeline-ideas");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pic, setPic] = useState("semua");
  const [showDone, setShowDone] = useState(true);
  const today = todayWib();

  return (
    <BdpmPage
      title="Pipeline proyek"
      subtitle="Lima langkah proyek Corporate Development — klik kartu untuk detail."
      actions={
        <Link href="/bdpm/ide/baru" className="btn-accent">
          <PlusIcon className="h-4 w-4" /> Ide baru
        </Link>
      }
    >
      <LoadView state={loadState.state} reload={loadState.reload}>
        {({ ideas }) => {
          if (ideas.length === 0) {
            return (
              <EmptyState
                title="Belum ada ide"
                description="Catat ide pertama dari hasil obrolan dengan pengusul."
                action="Catat ide baru"
                onAction={() => router.push("/bdpm/ide/baru")}
                icon={<PlusIcon className="h-8 w-8" />}
              />
            );
          }
          return <Board ideas={ideas} today={today} query={query} setQuery={setQuery} pic={pic} setPic={setPic} showDone={showDone} setShowDone={setShowDone} />;
        }}
      </LoadView>
    </BdpmPage>
  );
}

function Board({
  ideas, today, query, setQuery, pic, setPic, showDone, setShowDone,
}: {
  ideas: IdeaSummary[];
  today: string;
  query: string;
  setQuery: (v: string) => void;
  pic: string;
  setPic: (v: string) => void;
  showDone: boolean;
  setShowDone: (v: boolean) => void;
}) {
  const picOptions = useMemo(() => trackerPicOptions(ideas), [ideas]);
  const visible = useMemo(() => filterTrackerIdeas(ideas, { query, pic }), [ideas, query, pic]);
  const stopped = visible.filter((i) => i.status === "tidak_dilanjutkan");

  return (
    <>
      <section className="flex flex-wrap items-end gap-3 rounded-3xl border border-border bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.08),0_8px_20px_-4px_rgba(16,24,40,0.12)]">
        <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs font-semibold text-slate-600">
          Cari proyek / PIC
          <input className="field-input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="cth. UNISA" />
        </label>
        <label className="flex min-w-[160px] flex-col gap-1 text-xs font-semibold text-slate-600">
          PIC
          <select className="field-input" value={pic} onChange={(e) => setPic(e.target.value)}>
            <option value="semua">Semua PIC</option>
            {picOptions.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button type="button" className="chip h-[44px]" aria-pressed={showDone} onClick={() => setShowDone(!showDone)}>
          {showDone ? "✓ " : ""}Tampilkan yang selesai
        </button>
      </section>

      <div className="grid min-w-0 auto-cols-[minmax(210px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-3">
        {PROJECT_STEPS.map((step, index) => {
          const tone = COLUMN_TONE[index];
          const items = visible.filter(
            (i) => stepIndexOf(i.currentStage) === index && (showDone || i.status !== "selesai"),
          );
          return (
            <section key={step.label} className={`flex min-w-0 flex-col gap-2 rounded-3xl border p-3 ${tone.column}`} aria-label={step.label}>
              <header className="flex items-start justify-between gap-2 px-1 pb-1">
                <span className="flex min-w-0 items-start gap-2">
                  <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white ${tone.dot}`}>
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-800">{step.label}</span>
                    <span className="block text-[11px] text-slate-500">{step.hint}</span>
                  </span>
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-600 shadow-sm">{items.length}</span>
              </header>
              {items.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">Belum ada proyek</p>
              ) : (
                items.map((idea) => <PipelineCard key={idea.id} idea={idea} today={today} />)
              )}
            </section>
          );
        })}
      </div>

      {stopped.length > 0 ? (
        <details className="ocard">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">
            Tidak dilanjutkan ({stopped.length})
          </summary>
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {stopped.map((i) => (
              <li key={i.id}>
                <Link className="link" href={`/bdpm/proyek/${i.id}`}>{i.title}</Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
