"use client";

import { getBdpmApi } from "@/lib/bdpm/source";
import { canEdit } from "@/lib/bdpm/permissions";
import { RAG_LABELS } from "@/lib/bdpm/labels";
import { formatRp, todayWib, mondayOf, blockersText } from "@/lib/bdpm/messages";
import { rollupByMonth } from "@/lib/bdpm/rollup";
import type { Actor, IdeaDetail, Member, RagColor, CostKind, WeeklyReport } from "@/lib/bdpm/types";
import { LoadView, RagBadge, useLoad, parseRp } from "./common";
import { QuickForm, ReadList, type FieldSpec } from "./quick-form";
import { RowTools } from "./row-tools";
import { CostRollupTable } from "./cost-rollup";

const weeklyFields = (report?: WeeklyReport): FieldSpec[] => [
  { name: "done", label: "Yang selesai", kind: "textarea", required: true, initial: report?.done },
  { name: "next", label: "Rencana berikutnya", kind: "textarea", required: true, initial: report?.next },
  { name: "blockers", label: "Hambatan", kind: "textarea", initial: report?.blockers },
  { name: "demoable", label: "Hasil yang bisa dilihat/dicoba", kind: "textarea", initial: report?.demoable },
];

export function MonitoringSection({ idea, actor, onSaved }: { idea: IdeaDetail; actor: Actor; members: Member[]; onSaved: () => void }) {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.monitoring(idea.id), `mon-${idea.id}-${idea.currentStage}`);
  const editable = canEdit("board", idea, actor);

  return (
    <section className="ocard" aria-labelledby="monitoring-heading">
      <h2 id="monitoring-heading" className="text-sm font-bold">
        Laporan & pantau
      </h2>
      <div className="mt-3">
        <LoadView state={state} reload={reload}>
          {(data) => {
            const rag = data.rag;
            const refresh = () => {
              reload();
              onSaved();
            };
            return (
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <RagBadge rag={rag.effective} />
                    <span className="text-sm font-semibold">Hitungan: {RAG_LABELS[rag.computed]}</span>
                  </div>
                  {rag.override ? (
                    <p className="text-xs text-muted-foreground">
                      Ditimpa PM: {RAG_LABELS[rag.override]} ({rag.overrideReason})
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">Telat {rag.lateDays} hari</p>
                  <p className="text-xs text-muted-foreground">{data.costPct === null ? "Biaya: belum ada rencana" : `Biaya ${data.costPct}% dari rencana`}</p>
                  {rag.reasons.length > 0 ? (
                    <ul className="list-disc pl-4 text-xs text-muted-foreground">
                      {rag.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>

                <div className="flex flex-col gap-3 border-t border-border pt-3">
                  <h3 className="text-xs font-bold uppercase text-muted-foreground">Rencana vs realisasi</h3>
                  <ReadList
                    items={[
                      ["Rencana", formatRp(data.plannedRp)],
                      ["Realisasi", formatRp(data.actualRp)],
                    ]}
                  />
                  {data.costEntries.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada catatan biaya.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {data.costEntries.map((c) => (
                        <div key={c.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-1 text-sm">
                          <div>
                            <span className="font-semibold capitalize">{c.kind}</span> ({c.period}): {formatRp(c.amountRp)}
                            {c.note ? <div className="text-xs text-muted-foreground">{c.note}</div> : null}
                          </div>
                          {editable ? (
                            <RowTools id={c.id} name={`${c.kind} ${formatRp(c.amountRp)}`} onDone={refresh} onDelete={() => api.deleteCostEntry(idea.id, c.id)} />
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}

                  <h3 className="text-xs font-bold uppercase text-muted-foreground mt-2">Rekap per bulan</h3>
                  <CostRollupTable rows={rollupByMonth(data.costEntries)} />

                  {editable ? (
                    <QuickForm
                      prefix="cost"
                      submitLabel="Tambah biaya"
                      onDone={() => {
                        reload();
                        onSaved();
                      }}
                      onSubmit={(vals) =>
                        api.addCostEntry(idea.id, {
                          kind: (vals.kind as CostKind) || "rencana",
                          amountRp: parseRp(vals.amountRp ?? "") ?? 0,
                          period: vals.period ?? "",
                          note: vals.note || undefined,
                        })
                      }
                      fields={[
                        {
                          name: "kind",
                          label: "Jenis",
                          kind: "select",
                          options: [
                            { value: "rencana", label: "Rencana" },
                            { value: "realisasi", label: "Realisasi" },
                          ],
                        },
                        { name: "amountRp", label: "Jumlah (Rp)", kind: "rp", required: true },
                        { name: "period", label: "Periode", kind: "date", required: true, initial: todayWib(), hint: "Tanggal biaya (YYYY-MM-DD). Rekap bulanan dihitung otomatis." },
                        { name: "note", label: "Catatan" },
                      ]}
                    />
                  ) : null}
                </div>

                <div className="flex flex-col gap-3 border-t border-border pt-3">
                  <h3 className="text-xs font-bold uppercase text-muted-foreground">Laporan mingguan</h3>
                  {data.weeklyReports.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada laporan mingguan.</p>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {data.weeklyReports.map((w) => (
                        <div key={w.id} className="flex flex-col gap-2 border-b border-border pb-3">
                          <h4 className="text-xs font-bold text-muted-foreground">Minggu mulai {w.weekStart}</h4>
                          <ReadList
                            items={[
                              ["Selesai", w.done],
                              ["Berikutnya", w.next],
                              ["Hambatan", blockersText(w.blockers)],
                              ["Bisa dilihat/dicoba", w.demoable],
                            ]}
                          />
                          {editable ? (
                            <RowTools
                              id={w.id}
                              name={`laporan minggu ${w.weekStart}`}
                              onDone={refresh}
                              edit={{
                                onSubmit: (v) => api.updateWeeklyReport(idea.id, w.id, { done: v.done, next: v.next, blockers: v.blockers, demoable: v.demoable }),
                                fields: weeklyFields(w),
                              }}
                            />
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                  {editable ? (
                    <QuickForm
                      prefix="weekly"
                      submitLabel="Tambah laporan mingguan"
                      onDone={() => {
                        reload();
                        onSaved();
                      }}
                      onSubmit={async (vals) => {
                        const res = await api.addWeeklyReport(idea.id, {
                          weekStart: vals.weekStart ?? mondayOf(todayWib()),
                          done: vals.done ?? "",
                          next: vals.next ?? "",
                          blockers: vals.blockers ?? "",
                          demoable: vals.demoable ?? "",
                        });
                        return res.status === "conflict"
                          ? { status: "invalid", issues: [{ path: "weekStart", message: "Laporan untuk minggu ini sudah ada. Pakai tombol Ubah di laporan itu." }] }
                          : res;
                      }}
                      fields={[
                        { name: "weekStart", label: "Minggu mulai (hari Senin)", kind: "monday", required: true, initial: mondayOf(todayWib()) },
                        ...weeklyFields(),
                      ]}
                    />
                  ) : null}
                </div>

                {editable ? (
                  <div className="border-t border-border pt-3">
                    <h3 className="text-xs font-bold uppercase text-muted-foreground">Override RAG</h3>
                    <QuickForm
                      prefix="rag-override"
                      submitLabel="Simpan override RAG"
                      onDone={() => {
                        reload();
                        onSaved();
                      }}
                      onSubmit={async (vals) =>
                        vals.color && !vals.reason?.trim()
                          ? { status: "invalid", issues: [{ path: "reason", message: "Alasan wajib diisi kalau warnanya ditentukan sendiri." }] }
                          : api.setRagOverride(idea.id, { color: (vals.color as RagColor) || null, reason: vals.color ? (vals.reason ?? "") : "" })
                      }
                      fields={[
                        {
                          name: "color",
                          label: "Warna RAG",
                          kind: "select",
                          options: [
                            { value: "", label: "Ikuti hitungan" },
                            { value: "hijau", label: "Hijau" },
                            { value: "kuning", label: "Kuning" },
                            { value: "merah", label: "Merah" },
                          ],
                        },
                        { name: "reason", label: "Alasan", kind: "textarea", hint: "Wajib bila memilih warna. Tidak perlu untuk Ikuti hitungan." },
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            );
          }}
        </LoadView>
      </div>
    </section>
  );
}
