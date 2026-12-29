/** Hasil Whisper → baris transkrip yang bisa dibaca `parseTranscript` ("[12:03] isi"). */

export interface SpokenLine {
  /** detik sejak awal rekaman (atau awal potongan, sebelum digeser) */
  start: number;
  text: string;
}

const MAX_PROMPT = 500;
/** Kalimat penutup video yang sering dikarang Whisper saat tidak ada yang bicara. */
const INVENTED = /^(?:terima kasih (?:telah|sudah) menonton\b.*|selamat menikmati|sampai jumpa di video (?:selanjutnya|berikutnya)\b.*|jangan lupa (?:like|subscribe)\b.*|(?:subtitle|sub indo|teks|terjemahan)(?: by| oleh)\b.*)$/;

const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();

/** Buang kalimat karangan dan kalimat yang terulang-ulang karena model tersangkut. */
export function cleanLines(lines: readonly SpokenLine[]): SpokenLine[] {
  const out: SpokenLine[] = [];
  let last = "";
  let repeats = 0;
  for (const line of lines) {
    const text = line.text.replace(/\s+/g, " ").trim();
    const key = bare(text);
    if (!key || INVENTED.test(key)) continue;
    repeats = key === last ? repeats + 1 : 0;
    last = key;
    if (repeats >= 2) continue;
    out.push({ start: line.start, text });
  }
  return out;
}

export const wordCount = (lines: readonly SpokenLine[]): number =>
  lines.reduce((n, l) => n + (bare(l.text) ? bare(l.text).split(" ").length : 0), 0);

/** 75 → "01:15", 3723 → "1:02:03" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const rest = `${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return h ? `${h}:${rest}` : rest;
}

export function formatLines(lines: readonly SpokenLine[]): string {
  return lines.map((l) => `[${clock(l.start)}] ${l.text}`).join("\n");
}

/** Petunjuk ejaan nama untuk Whisper. Nama yang tidak ada di sini ditulis sesuai bunyinya. */
export function namesPrompt(names: readonly string[]): string {
  const unique = [...new Set(names.map((n) => n.replace(/\s+/g, " ").trim()).filter(Boolean))];
  let list = "";
  for (const name of unique) {
    const next = list ? `${list}, ${name}` : name;
    if (next.length > MAX_PROMPT - 60) break;
    list = next;
  }
  return list ? `Rapat Corporate Development Redigma membahas ${list}.` : "Rapat Corporate Development Redigma.";
}
