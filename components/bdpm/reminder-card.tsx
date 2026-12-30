"use client";

import { useState } from "react";
import { CopyIcon } from "@/components/bdpm/ui-bits";
import { reminderText } from "@/lib/bdpm/my-work";
import { agendaMeeting, todayWib } from "@/lib/bdpm/workplan";
import type { Escalation, FollowUp, IdeaSummary, Member } from "@/lib/bdpm/types";

/** Pengingat sebelum rapat Kamis: teksnya disusun otomatis, dikirim ke grup WA dengan sekali klik. */
export function ReminderCard({ ideas, escalations, followUps, members }: { ideas: readonly IdeaSummary[]; escalations: readonly Escalation[]; followUps: readonly FollowUp[]; members: readonly Member[] }) {
  const [message, setMessage] = useState<string | null>(null);
  const today = todayWib();
  const link = typeof window === "undefined" ? "/bdpm/tugasku" : `${window.location.origin}/bdpm/tugasku`;
  const text = reminderText({ ideas, escalations, followUps, members, meetingOn: agendaMeeting(today), today, link });

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Teks pengingat tersalin.");
    } catch {
      setMessage("Browser menolak menyalin. Buka isi pesannya lalu salin manual.");
    }
  }

  return (
    <section className="ocard flex min-w-0 flex-col gap-2" aria-labelledby="pengingat-tim">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="pengingat-tim" className="text-base font-bold">Pengingat ke grup tim</h2>
          <p className="text-xs text-muted-foreground">Kirim tiap Rabu. Isinya siapa yang belum update, tugas yang ditagih, dan yang perlu diputuskan.</p>
        </div>
        <span className="flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="btn-yellow">Kirim ke grup WA</a>
          <button type="button" className="chip" onClick={() => void copy()}><CopyIcon className="h-3.5 w-3.5" /> Salin pengingat</button>
        </span>
      </div>
      {message ? <p className="text-xs font-medium text-[#07569D]" role="status">{message}</p> : null}
      <details>
        <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Lihat isi pesan</summary>
        <p className="mt-2 whitespace-pre-wrap break-words rounded-2xl bg-slate-50 p-3 text-sm">{text}</p>
      </details>
    </section>
  );
}
