"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageFrame } from "@/components/shell";
import { DbGate, Field, LateBadge, ProgressBar, StageBadge, formatDate, formatDateTime } from "@/components/ui";
import { APP_NAME } from "@/lib/rd/config";
import { activityCsv, isValidDate, memberName, projectReportCsv, reportFor, todayStr, addDays, progressPct } from "@/lib/rd/domain";
import type { Db } from "@/lib/rd/types";

type PeriodPreset = "minggu" | "bulan" | "30" | "pilih";

export function ReportsScreen() {
  return (
    <PageFrame title="Laporan">
      <DbGate rows={4}>{(db) => <Reports db={db} />}</DbGate>
    </PageFrame>
  );
}

function Reports({ db }: { db: Db }) {
  const now = useMemo(() => new Date(), []);
  const today = useMemo(() => todayStr(now), [now]);

  const [preset, setPreset] = useState<PeriodPreset>("bulan");
  const [customFrom, setCustomFrom] = useState(() => addDays(today, -30));
  const [customTo, setCustomTo] = useState(today);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);
  const [showAllActivity, setShowAllActivity] = useState(false);

  const { from, to } = useMemo(() => {
    if (preset === "minggu") {
      const d = new Date(now);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(d.setDate(diff));
      return { from: todayStr(monday), to: today };
    }
    if (preset === "bulan") {
      const [y, m] = today.split("-");
      return { from: `${y}-${m}-01`, to: today };
    }
    if (preset === "30") {
      return { from: addDays(today, -29), to: today };
    }
    return { from: customFrom, to: customTo };
  }, [preset, now, today, customFrom, customTo]);

  const dateError = useMemo(() => {
    if (!isValidDate(from)) return { field: "from", msg: "Format tanggal awal tidak valid." };
    if (!isValidDate(to)) return { field: "to", msg: "Format tanggal akhir tidak valid." };
    if (from > to) return { field: "to", msg: "Tanggal akhir harus sama atau setelah tanggal awal." };
    return null;
  }, [from, to]);

  const report = useMemo(() => {
    if (dateError) return null;
    return reportFor(db, from, to);
  }, [db, from, to, dateError]);

  const downloadCsv = (csv: string, name: string) => {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloadMsg(`File ${name} diunduh.`);
    setTimeout(() => setDownloadMsg(null), 4000);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Print-only header */}
      <div className="hidden print:block">
        <h2 className="text-xl font-extrabold">Laporan {APP_NAME}</h2>
        <p className="text-sm">Periode {formatDate(from)} – {formatDate(to)}</p>
      </div>

      {/* Control panel */}
      <div className="ocard no-print flex flex-col gap-4">
        <div className="chip-row">
          <button
            type="button"
            className="chip"
            aria-pressed={preset === "minggu"}
            onClick={() => { setPreset("minggu"); setShowAllActivity(false); }}
          >
            Minggu ini
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={preset === "bulan"}
            onClick={() => { setPreset("bulan"); setShowAllActivity(false); }}
          >
            Bulan ini
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={preset === "30"}
            onClick={() => { setPreset("30"); setShowAllActivity(false); }}
          >
            30 hari
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={preset === "pilih"}
            onClick={() => { setPreset("pilih"); setShowAllActivity(false); }}
          >
            Pilih tanggal
          </button>
        </div>

        {preset === "pilih" ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Tanggal awal" id="from">
              <input
                id="from"
                type="date"
                className="field-input"
                value={customFrom}
                aria-invalid={dateError?.field === "from"}
                onChange={(e) => { setCustomFrom(e.target.value); setShowAllActivity(false); }}
              />
            </Field>
            <Field label="Tanggal akhir" id="to" error={dateError?.field === "to" ? dateError.msg : null}>
              <input
                id="to"
                type="date"
                className="field-input"
                value={customTo}
                aria-invalid={dateError?.field === "to"}
                onChange={(e) => { setCustomTo(e.target.value); setShowAllActivity(false); }}
              />
            </Field>
          </div>
        ) : null}

        <p className="text-xs text-muted-foreground">
          Periode: <span className="font-semibold">{formatDate(from)}</span> s.d. <span className="font-semibold">{formatDate(to)}</span>
        </p>

        {dateError && preset !== "pilih" ? (
          <p className="text-xs text-danger" role="alert">{dateError.msg}</p>
        ) : null}

        {report ? (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
            <button
              type="button"
              className="chip"
              onClick={() => downloadCsv(projectReportCsv(db, report, new Date(to + "T12:00:00")), `rd-tracker-ringkasan-${from}_${to}.csv`)}
            >
              Unduh CSV ringkasan
            </button>
            <button
              type="button"
              className="chip"
              onClick={() => downloadCsv(activityCsv(db, report), `rd-tracker-aktivitas-${from}_${to}.csv`)}
            >
              Unduh CSV aktivitas
            </button>
            <button
              type="button"
              className="btn-yellow text-xs py-2 px-4"
              onClick={() => window.print()}
            >
              Cetak / simpan PDF
            </button>
            {downloadMsg ? (
              <span className="text-xs text-primary font-medium" role="status">
                {downloadMsg}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {!report ? (
        <div className="ocard">
          <p className="text-sm text-muted-foreground">Pilih rentang tanggal yang valid untuk melihat laporan.</p>
        </div>
      ) : (
        <>
          {/* Summary grid */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <div className="ocard flex flex-col justify-between">
              <span className="text-xs text-muted-foreground">Proyek aktif</span>
              <span className="text-2xl font-extrabold">{report.summary.activeProjects}</span>
            </div>
            <div className="ocard flex flex-col justify-between">
              <span className="text-xs text-muted-foreground">Selesai di periode</span>
              <span className="text-2xl font-extrabold">{report.summary.finished}</span>
            </div>
            <div className="ocard flex flex-col justify-between">
              <span className="text-xs text-muted-foreground">Dihentikan</span>
              <span className="text-2xl font-extrabold">{report.summary.stopped}</span>
            </div>
            <div className="ocard flex flex-col justify-between">
              <span className="text-xs text-muted-foreground">Terlambat</span>
              <span className={`text-2xl font-extrabold ${report.summary.late > 0 ? "text-danger" : ""}`}>
                {report.summary.late}
              </span>
            </div>
            <div className="ocard flex flex-col justify-between">
              <span className="text-xs text-muted-foreground">Update harian</span>
              <span className="text-2xl font-extrabold">{report.summary.updates}</span>
            </div>
            <div className="ocard flex flex-col justify-between">
              <span className="text-xs text-muted-foreground">Hasil wajib terpenuhi</span>
              <span className="text-2xl font-extrabold">{report.summary.deliverablesDone}</span>
            </div>
          </div>

          {db.projects.length === 0 ? (
            <div className="ocard flex flex-col items-center gap-2 px-6 py-8 text-center">
              <h2 className="text-lg font-bold">Belum ada ide</h2>
              <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                Mulai dari{" "}
                <Link href="/projects/new/" className="link font-semibold">
                  Ide baru
                </Link>{" "}
                untuk mengajukan ide pertama. Unduh CSV tetap bisa dipakai (hanya baris judul).
              </p>
            </div>
          ) : (
          <>
          {/* Section: Ringkasan per proyek */}
          <section className="ocard flex flex-col gap-4">
            <h2 className="text-base font-bold">Ringkasan per proyek</h2>
            {report.projects.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tidak ada proyek di periode ini.</p>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block print:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs text-muted-foreground">
                        <th className="pb-3 pr-3 font-medium text-left">Proyek</th>
                        <th className="pb-3 pr-3 font-medium text-left">Kategori</th>
                        <th className="pb-3 pr-3 font-medium text-left">PIC</th>
                        <th className="pb-3 pr-3 font-medium text-left">Tahap</th>
                        <th className="pb-3 pr-3 font-medium text-left">Progress</th>
                        <th className="pb-3 pr-3 font-medium text-center">Update</th>
                        <th className="pb-3 pr-3 font-medium text-center">Hasil</th>
                        <th className="pb-3 pr-3 font-medium text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.projects.map((p) => {
                        const late = p.project.stage === "pengerjaan" && new Date(p.project.targetDate + "T23:59:59") < now;
                        return (
                          <tr key={p.project.id} className="border-t border-border">
                            <td className="py-3 pr-2 break-words max-w-xs">
                              <Link href={`/projects/${p.project.id}/`} className="link font-semibold">
                                {p.project.title}
                              </Link>
                            </td>
                            <td className="py-3 pr-2 text-muted-foreground">{p.project.category}</td>
                            <td className="py-3 pr-2 text-muted-foreground">{memberName(db, p.project.picId)}</td>
                            <td className="py-3 pr-2">
                              <StageBadge stage={p.project.stage} />
                            </td>
                            <td className="py-3 pr-2">
                              <div className="w-32">
                                <ProgressBar value={progressPct(p.project)} />
                              </div>
                            </td>
                            <td className="py-3 text-center tabular-nums">{p.updates}</td>
                            <td className="py-3 text-center tabular-nums">{p.deliverablesDone}</td>
                            <td className="py-3">
                              <LateBadge late={late} />
                              {!late && <span className="text-xs text-muted-foreground">-</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="flex flex-col gap-3 md:hidden print:hidden">
                  {report.projects.map((p) => {
                    const late = p.project.stage === "pengerjaan" && new Date(p.project.targetDate + "T23:59:59") < now;
                    return (
                      <div key={p.project.id} className="flex flex-col gap-2 p-3 rounded-lg border border-border bg-muted/30">
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/projects/${p.project.id}/`} className="link font-bold break-words">
                            {p.project.title}
                          </Link>
                          <StageBadge stage={p.project.stage} />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>{p.project.category} · PIC: {memberName(db, p.project.picId)}</span>
                          <LateBadge late={late} />
                        </div>
                        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1 border-t border-border">
                          <span>Update: <strong className="text-foreground">{p.updates}</strong></span>
                          <span>Hasil: <strong className="text-foreground">{p.deliverablesDone}</strong></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Section: Aktivitas */}
          <section className="ocard flex flex-col gap-4">
            <h2 className="text-base font-bold">Aktivitas ({report.rows.length})</h2>
            {report.rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tidak ada aktivitas di periode ini.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {(showAllActivity ? report.rows : report.rows.slice(0, 30)).map((r, idx) => {
                  const kindBadge =
                    r.kind === "update" ? (
                      <span className="badge badge-baru">Update harian</span>
                    ) : r.kind === "hasil" ? (
                      <span className="badge badge-selesai">Hasil wajib</span>
                    ) : r.kind === "tahap" ? (
                      <span className="badge badge-kirim">Tahap</span>
                    ) : (
                      <span className="badge badge-proses">Ringkasan mingguan</span>
                    );

                  return (
                    <div key={idx} className="flex flex-col gap-1 pb-3 border-b border-border last:border-0 last:pb-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {kindBadge}
                        <Link href={`/projects/${r.projectId}/`} className="min-w-0 truncate text-sm font-semibold text-primary hover:underline">
                          {r.projectTitle}
                        </Link>
                      </div>
                      <p className="text-sm whitespace-pre-wrap break-words line-clamp-3 text-foreground mt-1">
                        {r.detail}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {memberName(db, r.byId)} · {formatDateTime(r.at)}
                      </p>
                    </div>
                  );
                })}
                {report.rows.length > 30 && !showAllActivity ? (
                  <button
                    type="button"
                    className="chip self-start mt-2"
                    onClick={() => setShowAllActivity(true)}
                  >
                    Tampilkan semua ({report.rows.length})
                  </button>
                ) : null}
              </div>
            )}
          </section>
          </>
          )}
        </>
      )}
    </div>
  );
}
