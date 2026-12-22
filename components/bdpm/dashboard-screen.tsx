"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BdpmPage, useLoad, LoadView } from "@/components/bdpm/common";
import { EmptyState } from "@/components/bdpm/screen-state";
import { DashboardCostRollup } from "@/components/bdpm/cost-rollup";
import { ProjectTracker } from "@/components/bdpm/project-tracker";
import { AlertIcon, CalendarIcon, ChartIcon, PlusIcon, UsersIcon, picColor } from "@/components/bdpm/ui-bits";
import { getBdpmApi } from "@/lib/bdpm/source";
import type { DashboardResponse, IdeaSummary } from "@/lib/bdpm/types";
import { PROJECT_STEPS, formatTanggalId, progressValue } from "@/lib/bdpm/tracker";
import { attentionItems, buildTimeline, groupAttention, picWorkload, stepIndexOf, type AttentionItem } from "@/lib/bdpm/ops";
import { nextWeeklyMeeting, todayWib } from "@/lib/bdpm/workplan";

function greeting(now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }).format(now));
  return hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
}

function Hero({ data, attention, today }: { data: DashboardResponse; attention: AttentionItem[]; today: string }) {
  const active = data.ideas.filter((i) => i.status === "aktif");
  const running = active.filter((i) => !i.onHold);
  const held = active.filter((i) => i.onHold);
  const progresses = running.map(progressValue).filter((v): v is number => v != null);
  const avg = progresses.length ? Math.round(progresses.reduce((a, b) => a + b, 0) / progresses.length) : null;
  const meeting = nextWeeklyMeeting();
  const urgent = new Set(attention.filter((a) => a.severity === "tinggi").map((a) => a.ideaId)).size;

  const stats: [string, string | number, string][] = [
    ["Proyek berjalan", running.length, `${data.byStatus.selesai} sudah selesai`],
    ["Hold / dibukukan", held.length, "menunggu keputusan"],
    ["Perlu tindakan", new Set(attention.map((a) => a.ideaId)).size, `${urgent} mendesak`],
    ["Rata-rata progress", avg == null ? "—" : `${avg}%`, "proyek berjalan"],
  ];

  return (
    <section className="hero">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-white/80">{greeting()}, tim Corporate Development 👋</p>
          <h2 className="mt-1 text-2xl font-extrabold md:text-3xl">Semua proyek, satu tempat.</h2>
          <p className="mt-1 max-w-xl text-sm text-white/80">
            Pantau tahap, progress, dan keputusan tiap proyek sampai benar-benar dipakai user.
          </p>
        </div>
        <Link
          href="/bdpm/weekly"
          className="flex items-center gap-3 rounded-2xl bg-white/12 px-4 py-3 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)] hover:bg-white/18"
        >
          <CalendarIcon className="h-5 w-5 text-[#FEC701]" />
          <span className="leading-tight">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-white/70">Weekly berikutnya</span>
            <span className="block text-sm font-bold">
              Kamis, {formatTanggalId(meeting)} · 12.00–13.00
            </span>
          </span>
        </Link>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">
        {stats.map(([label, value, hint]) => (
          <div key={label} className="stat">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-white/70">{label}</span>
            <span className="text-2xl font-extrabold">{value}</span>
            <span className="text-[11px] text-white/70">{hint}</span>
          </div>
        ))}
      </div>
      <p className="sr-only">Hari ini {formatTanggalId(today)}</p>
    </section>
  );
}

function StepStrip({ ideas, step, onPick }: { ideas: IdeaSummary[]; step: number | null; onPick: (i: number) => void }) {
  return (
    <nav aria-label="Lima langkah proyek" className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-5">
      {PROJECT_STEPS.map((item, index) => {
        const inStep = ideas.filter((idea) => stepIndexOf(idea.currentStage) === index);
        const count = inStep.filter((i) => i.status === "aktif").length;
        const active = step === index;
        return (
          <button
            key={item.label}
            type="button"
            onClick={() => onPick(index)}
            aria-pressed={active}
            className={`ocard gap-1 text-left ${active ? "ring-2 ring-[#07569D]" : ""}`}
          >
            <span className="flex items-center justify-between">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#07569D] text-xs font-bold text-white">{index + 1}</span>
              <span className="text-2xl font-extrabold text-slate-900">{count}</span>
            </span>
            <span className="mt-1 text-sm font-bold leading-tight text-slate-800">{item.label}</span>
            <span className="text-xs leading-tight text-muted-foreground">{item.hint}</span>
          </button>
        );
      })}
    </nav>
  );
}

function AttentionCard({ items }: { items: AttentionItem[] }) {
  const [all, setAll] = useState(false);
  const rows = groupAttention(items);
  const shown = all ? rows : rows.slice(0, 6);
  return (
    <section className="ocard min-w-0" aria-labelledby="perhatian">
      <div className="flex items-center justify-between gap-2">
        <h2 id="perhatian" className="flex items-center gap-2 text-base font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-red-50 text-red-600"><AlertIcon className="h-4 w-4" /></span>
          Perlu tindakan
        </h2>
        <span className="badge badge-netral">{rows.length} proyek</span>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Semua proyek aman. Tidak ada yang perlu dikejar hari ini. 🎉</p>
      ) : (
        <ul className="mt-2 flex flex-col divide-y divide-slate-100">
          {shown.map((row) => (
            <li key={row.ideaId} className="flex min-w-0 items-start gap-3 py-2.5">
              <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${row.severity === "tinggi" ? "bg-red-500" : "bg-amber-400"}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <Link href={`/bdpm/ide/${row.ideaId}`} className="link text-sm">{row.title}</Link>
                <span className="block text-xs text-muted-foreground">{row.labels.join(" · ")}</span>
              </span>
              <span className={`badge ${row.severity === "tinggi" ? "badge-masalah" : "badge-proses"}`}>
                {row.severity === "tinggi" ? "Mendesak" : "Perhatikan"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 6 ? (
        <button type="button" className="chip mt-2 self-start" onClick={() => setAll(!all)}>
          {all ? "Ringkas" : `Lihat semua (${rows.length})`}
        </button>
      ) : null}
    </section>
  );
}

function WorkloadCard({ ideas, today }: { ideas: IdeaSummary[]; today: string }) {
  const rows = picWorkload(ideas, today);
  const max = Math.max(1, ...rows.map((r) => r.active + r.hold));
  return (
    <section className="ocard min-w-0" aria-labelledby="beban">
      <h2 id="beban" className="flex items-center gap-2 text-base font-bold">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-[#07569D]"><UsersIcon className="h-4 w-4" /></span>
        Beban kerja PIC
      </h2>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Belum ada PIC di proyek aktif.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-3">
          {rows.map((r) => {
            const c = picColor(r.name);
            return (
              <li key={r.name} className="min-w-0">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold" style={{ background: c.bg, color: c.fg }}>
                      {r.name.slice(0, 2).toUpperCase()}
                    </span>
                    {r.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {r.active} jalan{r.hold ? ` · ${r.hold} hold` : ""}{r.stale ? ` · ${r.stale} perlu update` : ""}
                  </span>
                </div>
                <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <span className="bg-[#07569D]" style={{ width: `${(r.active / max) * 100}%` }} />
                  <span className="bg-red-300" style={{ width: `${(r.hold / max) * 100}%` }} />
                </div>
                {r.avgProgress != null ? <p className="mt-1 text-[11px] text-muted-foreground">Rata-rata progress {r.avgProgress}%</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TimelineCard({ ideas, today }: { ideas: IdeaSummary[]; today: string }) {
  const t = buildTimeline(ideas, today);
  return (
    <section className="ocard min-w-0" aria-labelledby="timeline">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="timeline" className="flex items-center gap-2 text-base font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-amber-50 text-amber-600"><ChartIcon className="h-4 w-4" /></span>
          Timeline proyek
        </h2>
        {t ? (
          <span className="text-xs text-muted-foreground">
            {formatTanggalId(t.start)} – {formatTanggalId(t.end)}
          </span>
        ) : null}
      </div>
      {!t ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Isi tanggal mulai & target di proyek untuk melihat timeline.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {t.rows.map(({ idea, left, width, late }) => {
            const p = progressValue(idea);
            const tone = idea.status === "selesai" ? "bg-emerald-400" : idea.onHold ? "bg-slate-300" : late ? "bg-red-400" : "bg-[#07569D]";
            return (
              <div key={idea.id} className="grid min-w-0 grid-cols-[minmax(110px,170px)_1fr] items-center gap-3">
                <Link href={`/bdpm/ide/${idea.id}`} className="link truncate text-[13px]" title={idea.title}>{idea.title}</Link>
                <div className="relative h-6 rounded-lg bg-slate-50">
                  {t.todayPct != null ? (
                    <span className="absolute inset-y-[-4px] w-px bg-[#FEC701]" style={{ left: `${t.todayPct}%` }} aria-hidden />
                  ) : null}
                  <span
                    className={`absolute top-1 h-4 overflow-hidden rounded-md ${tone}`}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`${formatTanggalId(idea.startsOn)} → ${formatTanggalId(idea.targetOn)}`}
                  >
                    {p != null ? <span className="block h-full bg-white/35" style={{ width: `${p}%` }} /> : null}
                  </span>
                </div>
              </div>
            );
          })}
          <p className="mt-1 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded bg-[#07569D]" /> berjalan</span>
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded bg-red-400" /> lewat target</span>
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded bg-slate-300" /> hold</span>
            <span className="flex items-center gap-1"><span className="h-2 w-3 rounded bg-emerald-400" /> selesai</span>
            <span className="flex items-center gap-1"><span className="h-3 w-px bg-[#FEC701]" /> hari ini</span>
            <span>bagian terang = progress</span>
          </p>
        </div>
      )}
    </section>
  );
}

export function DashboardScreen() {
  const api = getBdpmApi();
  const loadState = useLoad(() => api.dashboard(), "dashboard");
  const router = useRouter();
  const [step, setStep] = useState<number | null>(null);
  const pickStep = (index: number) => {
    setStep((current) => (current === index ? null : index));
    document.getElementById("tracker-proyek")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <BdpmPage
      title="Dashboard"
      actions={
        <Link href="/bdpm/ide/baru" className="btn-accent">
          <PlusIcon className="h-4 w-4" /> Ide baru
        </Link>
      }
    >
      <LoadView state={loadState.state} reload={loadState.reload}>
        {(data: DashboardResponse) => {
          const today = todayWib();
          if (data.ideas.length === 0) {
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
          const attention = attentionItems(data.ideas, today);
          return (
            <div className="flex min-w-0 flex-col gap-5">
              <Hero data={data} attention={attention} today={today} />
              <StepStrip ideas={data.ideas} step={step} onPick={pickStep} />
              <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <AttentionCard items={attention} />
                <WorkloadCard ideas={data.ideas} today={today} />
              </div>
              <TimelineCard ideas={data.ideas} today={today} />
              <ProjectTracker
                ideas={data.ideas}
                stepStages={step === null ? null : PROJECT_STEPS[step].stages}
                stepLabel={step === null ? null : PROJECT_STEPS[step].label}
                onClearStep={() => setStep(null)}
              />
              {data.monthlyCost.length > 0 ? <DashboardCostRollup rows={data.monthlyCost} /> : null}
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}

