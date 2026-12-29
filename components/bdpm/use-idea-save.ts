"use client";

import { useState } from "react";
import { isOk } from "@/lib/bdpm/api";
import { errorMessage } from "@/lib/bdpm/messages";
import { saveIdeaSafely } from "@/lib/bdpm/safe-save";
import { getBdpmApi } from "@/lib/bdpm/source";
import { normalizeWorkplan } from "@/lib/bdpm/workplan";
import type { IdeaDetail, ProjectWorkplan, UpdateIdeaInput } from "@/lib/bdpm/types";

/** Menyimpan satu bagian proyek; `build` menempelkan perubahan ke data terbaru (null = sudah diubah orang lain). */
export function useIdeaSave(ideaId: string, onSaved: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(build: (wp: ProjectWorkplan, idea: IdeaDetail) => UpdateIdeaInput | null): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const res = await saveIdeaSafely(getBdpmApi(), ideaId, (idea) => build(normalizeWorkplan(idea.workplan), idea));
      if (isOk(res)) {
        onSaved();
        return true;
      }
      setError(`Belum tersimpan: ${errorMessage(res)}`);
      return false;
    } catch {
      setError("Belum tersimpan: terjadi kesalahan tak terduga.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, save, clearError: () => setError(null) };
}
