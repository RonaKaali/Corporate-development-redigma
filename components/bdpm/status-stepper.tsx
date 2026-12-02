"use client";

import type { ApiResult } from "@/lib/bdpm/api";
import { FormError, useSubmit } from "./common";

export function StatusStepper({
  title,
  steps,
  current,
  disabled,
  onMove,
  onDone,
}: {
  title: string;
  steps: { value: string; label: string }[];
  current: string;
  disabled: boolean;
  onMove: (next: string) => Promise<ApiResult<unknown>>;
  onDone: () => void;
}) {
  const { busy, error, run } = useSubmit();

  const currentIndex = steps.findIndex((s) => s.value === current);
  const currentStep = steps[currentIndex] ?? steps[0] ?? { value: current, label: current };

  const badgeClass =
    currentIndex === 0
      ? "badge badge-baru"
      : currentIndex === steps.length - 1
        ? "badge badge-selesai"
        : "badge badge-proses";

  const prevStep = currentIndex > 0 ? steps[currentIndex - 1] : undefined;
  const nextStep = currentIndex >= 0 && currentIndex < steps.length - 1 ? steps[currentIndex + 1] : undefined;

  const handleMove = (nextVal: string) => {
    run(() => onMove(nextVal), onDone);
  };

  return (
    <div className="flex flex-col gap-1 items-start">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={badgeClass}>{currentStep.label}</span>
        {!disabled ? (
          <div className="chip-row">
            {prevStep ? (
              <button
                type="button"
                disabled={busy}
                className="chip text-xs"
                aria-label={`Pindahkan "${title}" ke ${prevStep.label}`}
                onClick={() => handleMove(prevStep.value)}
              >
                ← {prevStep.label}
              </button>
            ) : null}
            {nextStep ? (
              <button
                type="button"
                disabled={busy}
                className="chip text-xs"
                aria-label={`Pindahkan "${title}" ke ${nextStep.label}`}
                onClick={() => handleMove(nextStep.value)}
              >
                {nextStep.label} →
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <FormError message={error} />
    </div>
  );
}
