"use client";

import { useState, type FormEvent } from "react";
import type { AllowedAction, CriteriaKey, IdeaDetail } from "@/lib/bdpm/types";
import { getBdpmApi } from "@/lib/bdpm/source";
import { actionLabel, DECISION_LABELS, ROLE_LABELS } from "@/lib/bdpm/labels";
import { errorMessage } from "@/lib/bdpm/messages";
import { Field, FormError } from "@/components/bdpm/common";

const CRITERIA_LABELS: Record<CriteriaKey, string> = {
  scqa_complete: "SCQA lengkap",
  t3_go: "syarat T3 (SCQA, target, lingkup, biaya, manfaat)",
  t4_go: "syarat T4 (dokumen program lengkap + PM ditunjuk)",
  closing_signed: "penutupan lengkap dan ditandatangani, sudah dipakai user, dan maintenance diserahkan ke Data IT (kartu Serah terima di tab Rencana kerja)",
};
import { isOk } from "@/lib/bdpm/api";

export function StageActions({
  idea,
  onDone,
}: {
  idea: IdeaDetail;
  onDone: () => void;
}) {
  const [selectedAction, setSelectedAction] = useState<AllowedAction | null>(null);
  const [reason, setReason] = useState("");
  const [resubmitCondition, setResubmitCondition] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const api = getBdpmApi();

  // Eskalasi punya formulir sendiri di bagian Eskalasi (endpoint /escalations, sama dengan aksi escalate).
  const actions = idea.allowedActions.filter((action) => action.decision !== "escalate");

  if (actions.length === 0 || idea.status === "selesai" || idea.status === "tidak_dilanjutkan") {
    return (
      <p className="text-muted-foreground text-sm">
        {idea.status === "selesai" || idea.status === "tidak_dilanjutkan"
          ? "Ide sudah final."
          : "Tidak ada aksi untuk peranmu di tahap ini."}
      </p>
    );
  }

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAction) return;

    if (selectedAction.needsReason && !reason.trim()) {
      setError("Alasan wajib diisi");
      return;
    }

    if (selectedAction.decision === "no_go" && !resubmitCondition.trim()) {
      setError("Syarat pengajuan ulang wajib diisi");
      return;
    }

    setBusy(true);
    setError(null);
    setConflict(false);

    const res = await api.transition(idea.id, {
      decision: selectedAction.decision,
      toStage: selectedAction.toStage,
      reason: reason.trim() || undefined,
      resubmitCondition: resubmitCondition.trim() || undefined,
      expectedFromStage: idea.currentStage,
    });

    setBusy(false);

    if (!isOk(res)) {
      setError(errorMessage(res));
      if (res.status === "conflict") {
        setConflict(true);
      }
      return;
    }

    setSelectedAction(null);
    setReason("");
    setResubmitCondition("");
    onDone();
  };

  return (
    <div className="space-y-3">
      {!selectedAction ? (
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => {
            const isGoClose = action.decision === "go" || action.decision === "close";
            return (
              <button
                key={`${action.decision}-${action.toStage}`}
                type="button"
                className={isGoClose ? "btn-yellow" : "chip"}
                onClick={() => {
                  setSelectedAction(action);
                  setError(null);
                  setConflict(false);
                  setReason("");
                  setResubmitCondition("");
                }}
              >
                {actionLabel(action)} · {ROLE_LABELS[action.role]}
              </button>
            );
          })}
        </div>
      ) : (
        <form onSubmit={handleConfirm} noValidate className="space-y-3 rounded-xl border border-border bg-muted p-3">
          <div className="text-sm font-bold">
            Aksi: {DECISION_LABELS[selectedAction.decision]} ({ROLE_LABELS[selectedAction.role]})
          </div>

          {selectedAction.criteriaKey && (
            <p className="text-xs text-muted-foreground">
              Dicek saat konfirmasi: {CRITERIA_LABELS[selectedAction.criteriaKey]}
            </p>
          )}

          {(selectedAction.needsReason || selectedAction.decision === "no_go") && (
            <Field label="Alasan" id="aksi-alasan">
              <textarea
                id="aksi-alasan"
                className="field-input"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </Field>
          )}

          {selectedAction.decision === "no_go" && (
            <>
              <Field label="Syarat pengajuan ulang" id="aksi-syarat">
                <input
                  id="aksi-syarat"
                  type="text"
                  className="field-input"
                  value={resubmitCondition}
                  onChange={(e) => setResubmitCondition(e.target.value)}
                  required
                />
              </Field>
              <p className="text-xs text-muted-foreground italic">
                Kabar ke pengusul (dicatat, belum dikirim): Terima kasih, ide belum dilanjutkan karena {reason || "..."}. Bisa diajukan ulang setelah {resubmitCondition || "..."}.
              </p>
            </>
          )}

          <FormError message={error} />

          {conflict && (
            <button
              type="button"
              className="link text-danger block text-xs"
              onClick={() => {
                setSelectedAction(null);
                setError(null);
                setConflict(false);
                onDone();
              }}
            >
              Muat ulang data ide
            </button>
          )}

          <div className="flex items-center gap-3">
            <button type="submit" className="btn-yellow" disabled={busy}>
              {busy ? <span className="spinner" aria-label="Memproses" /> : "Konfirmasi"}
            </button>
            <button
              type="button"
              className="link text-sm"
              onClick={() => setSelectedAction(null)}
            >
              Batal
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
