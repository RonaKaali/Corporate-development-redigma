import type { SVGProps } from "react";
import { splitPicNames } from "@/lib/bdpm/ops";
import { formatTanggalId } from "@/lib/bdpm/tracker";
import { daysBetween } from "@/lib/bdpm/workplan";

/** Komponen kecil bergaya Super App: chip PIC berwarna, progress bar, tanggal target, ikon. */

const PIC_COLORS = [
  { bg: "#e0f2fe", fg: "#0369a1" },
  { bg: "#fef3c7", fg: "#b45309" },
  { bg: "#dcfce7", fg: "#15803d" },
  { bg: "#f3e8ff", fg: "#7e22ce" },
  { bg: "#ffe4e6", fg: "#be123c" },
  { bg: "#ccfbf1", fg: "#0f766e" },
  { bg: "#e0e7ff", fg: "#4338ca" },
];

export function picColor(name: string) {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PIC_COLORS[h % PIC_COLORS.length];
}

export function PicChips({ value, empty = "Belum ada PIC" }: { value: string | null | undefined; empty?: string }) {
  const names = splitPicNames(value);
  if (names.length === 0) return <span className="text-[11px] font-medium text-muted-foreground">{empty}</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {names.map((n) => {
        const c = picColor(n);
        return (
          <span key={n} className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold" style={{ background: c.bg, color: c.fg }}>
            {n}
          </span>
        );
      })}
    </span>
  );
}

export function ProgressBar({ value, label = true, empty = "Progress belum diisi" }: { value: number | null; label?: boolean; empty?: string }) {
  if (value == null) return <span className="text-[11px] text-muted-foreground">{empty}</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="pbar" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
        <span style={{ width: `${value}%` }} />
      </span>
      {label ? <span className="shrink-0 text-[11px] font-bold text-slate-700">{value}%</span> : null}
    </span>
  );
}

/** Tanggal target dengan warna: merah bila lewat, kuning bila ≤ 7 hari. */
export function DueChip({ targetOn, today, active = true }: { targetOn: string | null | undefined; today: string; active?: boolean }) {
  if (!targetOn) return null;
  const left = daysBetween(today, targetOn);
  const tone = !active ? "text-muted-foreground" : left < 0 ? "text-red-600" : left <= 7 ? "text-amber-600" : "text-muted-foreground";
  return (
    <span className={`flex items-center gap-1 text-[11px] font-medium ${tone}`} title={`Target ${formatTanggalId(targetOn)}`}>
      <ClockIcon className="h-3 w-3" />
      {formatTanggalId(targetOn)}
      {active && left < 0 ? ` · telat ${-left} hr` : ""}
    </span>
  );
}

type IconProps = SVGProps<SVGSVGElement>;
const base = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", viewBox: "0 0 24 24", "aria-hidden": true } as const;

export function ClockIcon(p: IconProps) {
  return <svg {...base} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
}
export function AlertIcon(p: IconProps) {
  return <svg {...base} {...p}><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>;
}
export function UsersIcon(p: IconProps) {
  return <svg {...base} {...p}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
}
export function CalendarIcon(p: IconProps) {
  return <svg {...base} {...p}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>;
}
export function CopyIcon(p: IconProps) {
  return <svg {...base} {...p}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>;
}
export function PlusIcon(p: IconProps) {
  return <svg {...base} {...p}><path d="M12 5v14M5 12h14" /></svg>;
}
export function PauseIcon(p: IconProps) {
  return <svg {...base} {...p}><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>;
}
export function ChartIcon(p: IconProps) {
  return <svg {...base} {...p}><path d="M3 3v18h18" /><path d="m7 14 4-4 4 4 5-6" /></svg>;
}
