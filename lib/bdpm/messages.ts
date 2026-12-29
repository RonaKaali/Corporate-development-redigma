import { actionLabel, fieldLabel, STAGE_LABELS } from "./labels";
import type { ApiError, Stage } from "./types";

export function issueMessage(issue: { path: string; message: string }): string {
  if (issue.path === "pmId") return "Pilih anggota yang punya peran PM.";
  if (issue.path === "atasanId") return "Pilih anggota yang punya peran atasan.";
  return issue.message;
}

export function errorMessage(error: ApiError): string {
  switch (error.status) {
    case "unauthorized":
      return "Sesi habis. Silakan masuk lagi.";
    case "forbidden":
      if (error.reason === "read_only") return "Ide ini sudah final, tidak bisa diubah.";
      if (error.reason === "stage_locked") return "Bagian ini terkunci di tahap sekarang.";
      return "Kamu tidak punya akses untuk aksi ini.";
    case "invalid":
      return error.issues.length
        ? `Data belum valid: ${error.issues.map(issueMessage).join("; ")}`
        : "Data belum valid.";
    case "not_found":
      return "Data tidak ditemukan. Mungkin sudah dihapus.";
    case "conflict":
      if (error.detail) return error.detail;
      return error.currentStage
        ? `Tahap ide sudah berubah ke ${STAGE_LABELS[error.currentStage]}. Muat ulang lalu coba lagi.`
        : "Data sudah berubah atau bentrok. Muat ulang lalu coba lagi.";
    case "illegal_transition":
      return `Aksi ini tidak berlaku di tahap sekarang.${error.allowed.length ? ` Yang bisa: ${error.allowed.map(actionLabel).join(", ")}` : ""}`;
    case "criteria_unmet":
      return `Syarat belum lengkap: ${error.missing.map(fieldLabel).join(", ")}`;
    case "unavailable":
      return "Server tidak bisa menjangkau database atau jaringan terputus. Coba lagi sebentar.";
    case "error":
      return "Terjadi kesalahan tak terduga di server. Coba lagi nanti. Kalau berulang, hubungi admin.";
  }
}

export function readErrorMessage(error: ApiError): string {
  if (error.status === "forbidden" && !error.reason) {
    return "Akunmu belum terdaftar sebagai anggota tim BD/PM. Minta admin menambahkan akunmu, lalu muat ulang halaman ini.";
  }
  return errorMessage(error);
}

export function escalationStageMessage(stage: Stage): string {
  return `Eskalasi hanya bisa diajukan di tahap Pelaksanaan atau Pemantauan. Tahap sekarang: ${STAGE_LABELS[stage]}.`;
}

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  currencyDisplay: "symbol",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatRp(value: number | null | undefined): string {
  return value == null ? "-" : rupiah.format(value).replace(/\s/g, "");
}

/** Monday (YYYY-MM-DD) of the week that contains the given WIB date. */
export function mondayOf(ymd: string): string {
  const date = new Date(`${ymd}T00:00:00Z`);
  const back = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - back);
  return date.toISOString().slice(0, 10);
}

export function todayWib(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Timestamp (ISO, any zone) shown as "2 Des 2026 12.44 WIB". */
export function formatWibTime(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const text = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return `${text} WIB`;
}

export const blockersText = (value: string | null | undefined): string =>
  value && value.trim() ? value : "Tidak ada hambatan";
