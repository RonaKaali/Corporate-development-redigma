"use client";

import { useState } from "react";
import { getBdpmApi } from "@/lib/bdpm/source";
import { canEdit, canDecideScope, visibleFrom } from "@/lib/bdpm/permissions";
import { formatRp } from "@/lib/bdpm/messages";
import type { Actor, IdeaDetail, ScopeChange } from "@/lib/bdpm/types";
import { LoadView, useLoad, useSubmit, Field, parseSignedRp } from "./common";
import { QuickForm } from "./quick-form";

function formatDays(n: number): string {
  return n >= 0 ? `+${n} hari` : `${n} hari`;
}

function formatSignedRp(n: number): string {
  return n >= 0 ? `+${formatRp(n)}` : `-${formatRp(Math.abs(n))}`;
}

function DecisionForm({ ideaId, change, onDone }: { ideaId: string; change: ScopeChange; onDone: () => void }) {
  const api = getBdpmApi();
  const submitter = useSubmit();
  const [note, setNote] = useState("");
  const [inlineError, setInlineError] = useState<string | null>(null);

  const handleDecision = (approve: boolean) => {
    setInlineError(null);
    if (!approve && !note.trim()) {
      setInlineError("Alasan penolakan wajib diisi");
      return;
    }
    submitter.run(() => api.decideScopeChange(ideaId, change.id, { approve, note: note.trim() || undefined }), onDone);
  };

  return (
    <div className="flex flex-col gap-2 pt-2 border-t border-border">
      <Field
        id={`scope-${change.id}-note`}
        label="Catatan atasan"
        hint="Wajib diisi bila menolak."
        error={inlineError ?? submitter.error}
      >
        <textarea
          id={`scope-${change.id}-note`}
          className="field-input"
          rows={2}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (inlineError) setInlineError(null);
          }}
        />
      </Field>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn-yellow"
          disabled={submitter.busy}
          onClick={() => handleDecision(true)}
        >
          {submitter.busy ? "Memproses..." : "Setujui"}
        </button>
        <button
          type="button"
          className="chip text-xs"
          disabled={submitter.busy}
          onClick={() => handleDecision(false)}
        >
          {submitter.busy ? "Memproses..." : "Tolak"}
        </button>
      </div>
    </div>
  );
}

export function ScopeChangeSection({
  idea,
  actor,
  onSaved,
}: {
  idea: IdeaDetail;
  actor: Actor;
  onSaved: () => void;
}) {
  const api = getBdpmApi();
  const { state, reload } = useLoad(() => api.scopeChanges(idea.id), `scope-${idea.id}-${idea.currentStage}`);
  const canCreate = canEdit("scopeCreate", idea, actor);

  return (
    <section className="ocard" aria-labelledby="scope-heading">
      <h2 id="scope-heading" className="text-sm font-bold">
        Perubahan lingkup
      </h2>
      <div className="mt-3 flex flex-col gap-4">
        <LoadView state={state} reload={reload}>
          {(data) => {
            const changes = data.scopeChanges;
            return (
              <div className="flex flex-col gap-4">
                {changes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada usulan perubahan.</p>
                ) : (
                  <div className="flex flex-col gap-4">
                    {changes.map((c) => {
                      const badgeClass =
                        c.status === "disetujui"
                          ? "badge-selesai"
                          : c.status === "ditolak"
                            ? "badge-masalah"
                            : "badge-proses";
                      const badgeLabel =
                        c.status === "disetujui" ? "Disetujui" : c.status === "ditolak" ? "Ditolak" : "Diajukan";

                      return (
                        <div key={c.id} className="flex flex-col gap-2 border-b border-border pb-3 text-sm">
                          <div className="flex items-start justify-between gap-2">
                            <span className="whitespace-pre-wrap break-words font-semibold">{c.proposal}</span>
                            <span className={`badge ${badgeClass}`}>{badgeLabel}</span>
                          </div>
                          <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words">
                            Alasan: {c.reason}
                          </p>
                          <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3">
                            <span>Dampak jadwal: {formatDays(c.scheduleImpactDays)}</span>
                            <span>Dampak biaya: {formatSignedRp(c.costImpactRp)}</span>
                          </div>
                          {c.decisionNote ? (
                            <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words">
                              Catatan atasan: {c.decisionNote}
                            </p>
                          ) : null}
                          {c.status === "diajukan" ? (
                            canDecideScope(idea, actor, c) ? (
                              <DecisionForm
                                ideaId={idea.id}
                                change={c}
                                onDone={() => {
                                  reload();
                                  onSaved();
                                }}
                              />
                            ) : (
                              <p className="text-xs text-muted-foreground">Menunggu keputusan atasan.</p>
                            )
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }}
        </LoadView>

        {canCreate ? (
          <QuickForm
            prefix="scope"
            submitLabel="Ajukan perubahan"
            onDone={() => {
              reload();
              onSaved();
            }}
            onSubmit={(vals) =>
              api.addScopeChange(idea.id, {
                proposal: vals.proposal ?? "",
                reason: vals.reason ?? "",
                scheduleImpactDays: Number.parseInt(vals.scheduleImpactDays ?? "0", 10),
                costImpactRp: parseSignedRp(vals.costImpactRp ?? "") ?? 0,
              })
            }
            fields={[
              { name: "proposal", label: "Usulan perubahan", kind: "textarea", required: true },
              { name: "reason", label: "Alasan", kind: "textarea", required: true },
              {
                name: "scheduleImpactDays",
                label: "Dampak jadwal (hari, boleh negatif)",
                kind: "int",
                required: true,
                signed: true,
                initial: "0",
                hint: "Isi 0 bila tidak ada. Angka negatif berarti jadwal lebih cepat.",
              },
              {
                name: "costImpactRp",
                label: "Dampak biaya (Rp, boleh negatif)",
                kind: "rp",
                required: true,
                signed: true,
                initial: "0",
                hint: "Angka negatif berarti penghematan.",
              },
            ]}
          />
        ) : (
          <div>
            {idea.status === "aktif" && visibleFrom("scope", idea.currentStage) ? (
              <p className="text-xs text-muted-foreground">Hanya PM yang ditunjuk bisa mengajukan perubahan.</p>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
