"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BdpmPage, LoadView, useLoad } from "@/components/bdpm/common";
import { isOk, type ApiResult } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { projectHref } from "@/lib/bdpm/project-access";
import { formatTanggalPanjang } from "@/lib/bdpm/notulen";
import { relativeDays, todayWib } from "@/lib/bdpm/workplan";
import {
  CALENDAR_KIND_LABELS,
  calendarEvents,
  isWeeklyDay,
  monthGrid,
  monthLabel,
  reminders,
  shiftMonth,
  type CalendarEvent,
  type CalendarKind,
} from "@/lib/bdpm/calendar";
import type { IdeaSummary } from "@/lib/bdpm/types";

const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MAX_IN_CELL = 3;

const TONE: Record<CalendarKind, string> = {
  jadwal_update: "bg-amber-100 text-amber-900",
  target: "bg-rose-100 text-rose-900",
  meeting: "bg-sky-100 text-sky-900",
  update: "bg-emerald-100 text-emerald-900",
  keputusan: "bg-violet-100 text-violet-900",
  langkah: "bg-emerald-50 text-emerald-800",
  mulai: "bg-slate-100 text-slate-700",
  demo: "bg-cyan-100 text-cyan-900",
};
const tone = (e: CalendarEvent) => (e.overdue ? "bg-red-600 text-white" : TONE[e.kind]);

const eventHref = (e: CalendarEvent) => `${projectHref(e.ideaId)}?tab=${e.tab}`;

function EventRow({ event, today, showDate = false }: { event: CalendarEvent; today: string; showDate?: boolean }) {
  return (
    <li className="min-w-0 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${tone(event)}`}>{CALENDAR_KIND_LABELS[event.kind]}</span>
        {showDate && !event.overdue ? <span className="text-xs text-muted-foreground">{relativeDays(event.on, today)}</span> : null}
      </div>
      <Link href={eventHref(event)} className="link mt-1 block font-semibold break-words">{event.ideaTitle}</Link>
      {event.text ? <p className="line-clamp-3 break-words text-slate-600">{event.text}</p> : null}
    </li>
  );
}

function CalendarView({ ideas }: { ideas: IdeaSummary[] }) {
  const today = todayWib();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [project, setProject] = useState("semua");
  const events = useMemo(() => calendarEvents(ideas, today), [ideas, today]);
  const shown = useMemo(() => (project === "semua" ? events : events.filter((e) => e.ideaId === project)), [events, project]);
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of shown) map.set(e.on, [...(map.get(e.on) ?? []), e]);
    return map;
  }, [shown]);
  const upcoming = reminders(shown, today);
  const dayEvents = byDate.get(selected) ?? [];

  const go = (next: string) => {
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : `${next}-01`);
  };

  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="ocard min-w-0 self-start" aria-labelledby="kalender-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="kalender-heading" className="text-lg font-extrabold capitalize text-slate-900" aria-live="polite">{monthLabel(month)}</h2>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <select aria-label="Pilih proyek" className="field-input sm:!w-auto sm:max-w-[220px]" value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="semua">Semua proyek</option>
              {ideas.map((i) => (
                <option key={i.id} value={i.id}>{i.title}</option>
              ))}
            </select>
            <button type="button" className="btn-line" onClick={() => go(shiftMonth(month, -1))} aria-label="Bulan sebelumnya">‹</button>
            <button type="button" className="btn-line" onClick={() => go(today.slice(0, 7))}>Hari ini</button>
            <button type="button" className="btn-line" onClick={() => go(shiftMonth(month, 1))} aria-label="Bulan berikutnya">›</button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-border bg-slate-200">
          {DAYS.map((d) => (
            <div key={d} className="bg-slate-50 py-1.5 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500">{d}</div>
          ))}
          {monthGrid(month).map((date) => {
            const list = byDate.get(date) ?? [];
            const outside = date.slice(0, 7) !== month;
            const isToday = date === today;
            const active = date === selected;
            const label = `${formatTanggalPanjang(date)}${list.length ? `, ${list.length} catatan` : ""}`;
            return (
              <button
                key={date}
                type="button"
                onClick={() => setSelected(date)}
                aria-label={label}
                aria-pressed={active}
                className={`flex min-h-[58px] min-w-0 flex-col gap-1 p-1 text-left align-top transition sm:min-h-[104px] sm:p-1.5 ${outside ? "bg-slate-50 text-slate-400" : "bg-white hover:bg-sky-50"} ${active ? "ring-2 ring-inset ring-[#07569D]" : ""}`}
              >
                <span className="flex items-center justify-between gap-1">
                  <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${isToday ? "bg-[#07569D] text-white" : ""}`}>{Number(date.slice(8))}</span>
                  {isWeeklyDay(date) && !outside ? <span className="hidden text-[10px] font-semibold text-slate-400 sm:inline" title="Weekly follow-up, Kamis 12.00–13.00 WIB">Weekly</span> : null}
                </span>
                <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                  {list.slice(0, MAX_IN_CELL).map((e) => (
                    <span key={e.id} className={`truncate rounded px-1 py-px text-[11px] font-semibold ${tone(e)}`} title={`${CALENDAR_KIND_LABELS[e.kind]}: ${e.ideaTitle}`}>{e.ideaTitle}</span>
                  ))}
                  {list.length > MAX_IN_CELL ? <span className="px-1 text-[11px] font-semibold text-slate-500">+{list.length - MAX_IN_CELL} lagi</span> : null}
                </span>
                <span className="flex flex-wrap gap-0.5 sm:hidden">
                  {list.slice(0, 5).map((e) => <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${e.overdue ? "bg-red-600" : "bg-[#07569D]"}`} />)}
                </span>
              </button>
            );
          })}
        </div>

        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Arti warna">
          <li className="rounded-md bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">Sudah lewat</li>
          {(Object.keys(CALENDAR_KIND_LABELS) as CalendarKind[]).map((k) => (
            <li key={k} className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${TONE[k]}`}>{CALENDAR_KIND_LABELS[k]}</li>
          ))}
        </ul>
      </section>

      <aside className="flex min-w-0 flex-col gap-5">
        <section className="ocard min-w-0" aria-labelledby="hari-heading">
          <h2 id="hari-heading" className="text-base font-bold">{formatTanggalPanjang(selected)}</h2>
          {isWeeklyDay(selected) ? <p className="text-xs font-semibold text-[#07569D]">Weekly follow-up 12.00–13.00 WIB</p> : null}
          {dayEvents.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">Tidak ada catatan di tanggal ini.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-slate-100">{dayEvents.map((e) => <EventRow key={e.id} event={e} today={today} />)}</ul>
          )}
        </section>
        <section className="ocard min-w-0" aria-labelledby="pengingat-heading">
          <h2 id="pengingat-heading" className="text-base font-bold">Pengingat</h2>
          <p className="text-xs text-muted-foreground">Yang sudah lewat dan 14 hari ke depan. Proyek berjalan ditagih update paling lambat 7 hari sekali.</p>
          {upcoming.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Tidak ada pengingat.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-slate-100">{upcoming.map((e) => <EventRow key={e.id} event={e} today={today} showDate />)}</ul>
          )}
        </section>
      </aside>
    </div>
  );
}

/** Menu Kalender: rekap tanggal proyek di-update + pengingat jadwal update, target, dan meeting. */
export function CalendarScreen() {
  const api = getBdpmApi();
  const { state, reload } = useLoad(async (): Promise<ApiResult<{ ideas: IdeaSummary[] }>> => {
    const res = await api.listIdeas();
    return isOk(res) ? { status: "ok", ideas: res.ideas } : res;
  }, "kalender");
  return (
    <BdpmPage title="Kalender" subtitle="Rekap kapan proyek di-update, dan pengingat jadwal update, target, serta meeting.">
      <LoadView state={state} reload={reload}>{({ ideas }) => <CalendarView ideas={ideas} />}</LoadView>
    </BdpmPage>
  );
}
