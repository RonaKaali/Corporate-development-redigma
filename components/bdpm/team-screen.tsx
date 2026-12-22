"use client";

import { useState } from "react";
import Link from "next/link";
import { BdpmPage, LoadView, StageBadge, useLoad } from "@/components/bdpm/common";
import { ProjectTracker } from "@/components/bdpm/project-tracker";
import { ProgressBar, picColor } from "@/components/bdpm/ui-bits";
import { isOk, type ApiResult } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { ROLE_LABELS } from "@/lib/bdpm/labels";
import { DECISION_KIND_LABELS } from "@/lib/bdpm/ops";
import { personHref, personProfile, teamList, type HistoryEvent, type PersonStats } from "@/lib/bdpm/people";
import { formatTanggalId } from "@/lib/bdpm/tracker";
import { todayWib } from "@/lib/bdpm/workplan";
import type { IdeaSummary, Member, Role } from "@/lib/bdpm/types";

type TeamData = { ideas: IdeaSummary[]; members: Member[] };

function useTeamData() {
  const api = getBdpmApi();
  return useLoad(async (): Promise<ApiResult<TeamData>> => {
    const [dash, mem] = await Promise.all([api.dashboard(), api.members()]);
    if (!isOk(dash)) return dash;
    if (!isOk(mem)) return mem;
    return { status: "ok", ideas: dash.ideas, members: mem.members };
  }, "tim");
}

function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const c = picColor(name);
  const dim = size === "lg" ? "h-14 w-14 text-lg" : "h-10 w-10 text-sm";
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-bold ${dim}`} style={{ background: c.bg, color: c.fg }} aria-hidden>
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}

function RoleChips({ roles }: { roles: readonly Role[] }) {
  if (roles.length === 0) return <span className="text-xs text-muted-foreground">Hanya baca</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {roles.map((r) => (
        <span key={r} className="badge badge-netral">{ROLE_LABELS[r]}</span>
      ))}
    </span>
  );
}

function statLine(s: PersonStats): string {
  const parts = [`${s.running} jalan`];
  if (s.hold) parts.push(`${s.hold} hold`);
  if (s.done) parts.push(`${s.done} selesai`);
  if (s.stale) parts.push(`${s.stale} perlu update`);
  return parts.join(" · ");
}

/** Halaman Tim: satu kartu per orang, klik untuk data & riwayat lengkap. */
export function TeamScreen() {
  const { state, reload } = useTeamData();
  const today = todayWib();
  return (
    <BdpmPage title="Tim" subtitle="Data tiap anggota: proyek yang dipegang, peran di sistem, dan riwayat kegiatannya.">
      <LoadView state={state} reload={reload}>
        {({ ideas, members }) => {
          const people = teamList(ideas, members, today);
          return (
            <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {people.map((p) => (
                <Link key={p.member?.userId ?? p.name} href={personHref(p.name)} className="ocard flex min-w-0 flex-col gap-3 transition hover:ring-2 hover:ring-[#07569D]">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar name={p.name} />
                    <span className="min-w-0">
                      <span className="block truncate text-base font-bold text-slate-900">{p.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {p.member ? p.member.displayName : "Belum punya akun di aplikasi"}
                      </span>
                    </span>
                  </span>
                  {p.member ? <RoleChips roles={p.member.roles} /> : null}
                  <span className="text-sm text-slate-700">{statLine(p.stats)}</span>
                  <ProgressBar value={p.stats.avgProgress} empty="Belum ada progress proyek berjalan" />
                  <span className="link text-xs">Info selengkapnya →</span>
                </Link>
              ))}
            </div>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}

const KIND_LABEL: Record<HistoryEvent["kind"], string> = { update: "Update", langkah: "Langkah", keputusan: "Keputusan" };
const KIND_CLASS: Record<HistoryEvent["kind"], string> = { update: "badge-baru", langkah: "badge-selesai", keputusan: "badge-proses" };

function History({ events }: { events: HistoryEvent[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? events : events.slice(0, 15);
  return (
    <section className="ocard min-w-0" aria-labelledby="riwayat-orang">
      <div className="flex items-center justify-between gap-2">
        <h2 id="riwayat-orang" className="text-base font-bold">Riwayat kegiatan</h2>
        <span className="text-xs text-muted-foreground">{events.length} catatan</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Dari update progres yang ditulis atas namanya, langkah kerja yang selesai di proyeknya, dan keputusan weekly.
      </p>
      {events.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Belum ada riwayat.</p>
      ) : (
        <ol className="mt-3 flex flex-col">
          {shown.map((e, i) => (
            <li key={`${e.ideaId}-${e.kind}-${e.on}-${i}`} className="relative flex gap-3 pb-4 pl-1 last:pb-0">
              <span className="relative flex flex-col items-center">
                <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-[#07569D]" aria-hidden />
                {i < shown.length - 1 ? <span className="w-px flex-1 bg-slate-200" aria-hidden /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-semibold text-slate-700">{formatTanggalId(e.on)}</span>
                  <span className={`badge ${KIND_CLASS[e.kind]}`}>
                    {e.kind === "keputusan" && e.decision ? `Keputusan: ${DECISION_KIND_LABELS[e.decision]}` : KIND_LABEL[e.kind]}
                  </span>
                  <Link href={`/bdpm/proyek/${e.ideaId}`} className="link">{e.ideaTitle}</Link>
                </span>
                {e.text ? <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{e.text}</p> : null}
              </span>
            </li>
          ))}
        </ol>
      )}
      {events.length > 15 ? (
        <button type="button" className="chip mt-3" onClick={() => setAll(!all)}>
          {all ? "Tampilkan 15 terbaru" : `Tampilkan semua (${events.length})`}
        </button>
      ) : null}
    </section>
  );
}

/** Data & riwayat satu orang. */
export function PersonScreen({ name }: { name: string }) {
  const { state, reload } = useTeamData();
  const today = todayWib();
  return (
    <BdpmPage title={name} back={{ href: "/bdpm/tim", label: "Kembali ke daftar tim" }}>
      <LoadView state={state} reload={reload}>
        {({ ideas, members }) => {
          const p = personProfile(name, ideas, members, today);
          const stats: [string, string | number][] = [
            ["Berjalan", p.stats.running],
            ["Hold", p.stats.hold],
            ["Selesai", p.stats.done],
            ["Perlu update", p.stats.stale],
            ["Rata-rata progress", p.stats.avgProgress == null ? "—" : `${p.stats.avgProgress}%`],
          ];
          if (!p.member && p.picIdeas.length === 0 && p.history.length === 0) {
            return (
              <section className="ocard">
                <p className="text-sm text-muted-foreground">Belum ada data untuk nama &quot;{name}&quot;.</p>
              </section>
            );
          }
          return (
            <>
              <section className="ocard flex min-w-0 flex-row flex-wrap items-center gap-4">
                <Avatar name={p.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-extrabold text-slate-900">{p.name}</h2>
                  {p.member ? (
                    <>
                      <p className="truncate text-sm text-slate-600">{p.member.displayName} · {p.member.email}</p>
                      <div className="mt-1.5"><RoleChips roles={p.member.roles} /></div>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Nama PIC ini belum terhubung ke akun aplikasi. Data diambil dari kolom PIC proyek.
                    </p>
                  )}
                </div>
              </section>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {stats.map(([label, value]) => (
                  <div key={label} className="ocard flex flex-col gap-0.5 !py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
                    <span className="text-2xl font-extrabold text-slate-900">{value}</span>
                  </div>
                ))}
              </div>

              <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
                <div className="flex min-w-0 flex-col gap-5">
                  {p.picIdeas.length ? (
                    <ProjectTracker ideas={p.picIdeas} title="Proyek sebagai PIC" />
                  ) : (
                    <section className="ocard"><p className="text-sm text-muted-foreground">Belum menjadi PIC di proyek mana pun.</p></section>
                  )}
                  {p.accountIdeas.length ? (
                    <section className="ocard min-w-0" aria-labelledby="peran-sistem">
                      <h2 id="peran-sistem" className="text-base font-bold">Peran di sistem (bukan PIC)</h2>
                      <ul className="mt-2 flex flex-col divide-y divide-slate-100">
                        {p.accountIdeas.map(({ idea, roles }) => (
                          <li key={idea.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                            <Link href={`/bdpm/proyek/${idea.id}`} className="link text-sm">{idea.title}</Link>
                            <span className="flex flex-wrap items-center gap-1.5">
                              <RoleChips roles={roles} />
                              <StageBadge stage={idea.currentStage} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                </div>
                <History events={p.history} />
              </div>
            </>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
