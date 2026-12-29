import { isOk, type ApiResult, type BdpmApi } from "./api";
import type { IdeaDetail, UpdateIdeaInput, WorkplanMeeting } from "./types";

/**
 * Simpan perubahan proyek tanpa menimpa tulisan orang lain.
 * Rencana kerja disimpan sebagai satu kesatuan, jadi sebelum menyimpan data terbaru dibaca
 * dulu, perubahan ditempelkan di atasnya, dan server menolak bila datanya berubah lagi
 * di antaranya (lalu diulang).
 */

export const SECTION_CHANGED =
  "Bagian ini baru saja diubah orang lain, jadi isianmu belum disimpan supaya tidak menimpa. Salin dulu isianmu, muat ulang halaman, lalu isi lagi.";

const MAX_TRIES = 5;

/** `build` menerima data terbaru; null = isian yang sama sudah diubah orang lain. */
export async function saveIdeaSafely(
  api: Pick<BdpmApi, "getIdea" | "updateIdea">,
  ideaId: string,
  build: (fresh: IdeaDetail) => UpdateIdeaInput | null,
): Promise<ApiResult<{ idea: IdeaDetail }>> {
  for (let i = 0; i < MAX_TRIES; i += 1) {
    const read = await api.getIdea(ideaId);
    if (!isOk(read)) return read;
    const input = build(read.idea);
    if (!input) return { status: "conflict", detail: SECTION_CHANGED };
    if (Object.keys(input).length === 0) return read;
    const res = await api.updateIdea(ideaId, { ...input, expectedUpdatedAt: read.idea.updatedAt });
    if (res.status !== "conflict") return res;
  }
  return { status: "conflict" };
}

export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Hanya isian yang diubah di form ini; null bila salah satunya juga sudah diubah orang lain. */
export function changedFields<T extends object>(opened: T, edited: T, fresh: T): Partial<T> | null {
  const out: Partial<T> = {};
  for (const key of Object.keys(edited) as (keyof T)[]) {
    if (same(opened[key], edited[key])) continue;
    if (!same(opened[key], fresh[key]) && !same(edited[key], fresh[key])) return null;
    out[key] = edited[key];
  }
  return out;
}

/** Ganti satu notulensi; null bila sudah diubah / dihapus orang lain sejak dibuka. */
export function meetingsWith(fresh: readonly WorkplanMeeting[], opened: WorkplanMeeting, edited: WorkplanMeeting): WorkplanMeeting[] | null {
  const current = fresh.find((m) => m.id === opened.id);
  if (!current || !same(current, opened)) return null;
  return fresh.map((m) => (m.id === opened.id ? edited : m));
}
