import type { SpokenLine } from "./text";

export type SendResult =
  | { kind: "ok"; lines: SpokenLine[] }
  /** gangguan sementara, layak dicoba lagi otomatis */
  | { kind: "retry" }
  /** percuma diulang sampai pengguna bertindak */
  | { kind: "stop"; message: string };

const TIMEOUT_MS = 120_000;

/** Kirim satu potongan suara ke server dan ambil teksnya. */
export async function sendPart(wav: Blob, prompt: string, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const body = new FormData();
  body.set("audio", wav, "bagian.wav");
  body.set("prompt", prompt);
  let status: number;
  let data: { status?: string; reason?: string; lines?: SpokenLine[] };
  try {
    const res = await fetchImpl("/api/bdpm/transcribe", { method: "POST", credentials: "same-origin", body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    status = res.status;
    data = await res.json();
  } catch {
    return { kind: "retry" };
  }
  if (data.status === "ok" && Array.isArray(data.lines)) return { kind: "ok", lines: data.lines };
  if (status === 401) return { kind: "stop", message: "Sesi habis. Masuk lagi di tab baru, lalu tekan Coba lagi. Rekaman tetap aman di sini." };
  if (status === 403) return { kind: "stop", message: "Akunmu tidak punya akses untuk membuat transkrip." };
  if (status === 400) return { kind: "stop", message: "Potongan suara ini ditolak server. Unduh rekamannya, lalu hubungi admin." };
  if (data.reason === "limit") return { kind: "stop", message: "Jatah transkrip gratis hari ini habis. Jatahnya terisi lagi jam 07.00 WIB. Rekaman tetap aman di sini, tekan Coba lagi setelah itu." };
  if (data.reason === "off") return { kind: "stop", message: "Mesin transkrip belum aktif di alamat ini. Rekaman tetap bisa diunduh." };
  return { kind: "retry" };
}
