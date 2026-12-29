import { SAMPLE_RATE, WAV_HEADER, quietestPoint, speechMap, speechSeconds, wavHeader } from "./audio";
import { cleanLines, wordCount, type SpokenLine } from "./text";

/** Whisper versi besar di Cloudflare Workers AI. */
export const WHISPER_MODEL = "@cf/openai/whisper-large-v3-turbo";

export interface WhisperInput {
  audio: string;
  language: "id";
  task: "transcribe";
  beam_size: number;
  condition_on_previous_text: boolean;
  vad_filter: boolean;
  initial_prompt: string;
}

export type RunWhisper = (input: WhisperInput) => Promise<unknown>;

/** Bicara normal menghasilkan puluhan kata per potongan. Sesedikit ini berarti mungkin karangan model. */
const FEW_WORDS = 6;
/** Kata per detik. Bicara biasa sekitar 2 sampai 3. */
const SLOW_SPEECH = 1.6;
/** Selisih kata yang berarti ada kalimat terlewat, bukan sekadar beda ejaan. */
const MISSED_WORDS = 4;
const SPLIT_FROM = 8;
/** Kalimat pendek yang muncul saat tidak ada yang bicara selama ini (detik) dianggap karangan, misalnya "Terima kasih." */
const MIN_SPEECH = 0.3;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

interface Segment extends SpokenLine {
  end?: number;
}

export function readOutput(output: unknown): Segment[] {
  if (!isRecord(output)) throw new Error("bentuk jawaban Whisper tidak dikenal");
  const segments = Array.isArray(output.segments) ? output.segments.filter(isRecord) : [];
  const lines = segments.flatMap((s) => (typeof s.text === "string" ? [{ start: typeof s.start === "number" ? s.start : 0, text: s.text, ...(typeof s.end === "number" ? { end: s.end } : {}) }] : []));
  if (lines.length) return lines;
  const info = isRecord(output.transcription_info) ? output.transcription_info : {};
  const text = typeof output.text === "string" ? output.text : info.text;
  if (typeof text !== "string") throw new Error("bentuk jawaban Whisper tidak dikenal");
  return [{ start: 0, text }];
}

const HEADER_SAMPLES = WAV_HEADER / 2;

function toBase64(pcm: Int16Array): string {
  return Buffer.concat([Buffer.from(wavHeader(pcm.byteLength)), Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)]).toString("base64");
}

/**
 * Satu potongan WAV 16 kHz mono → teks, dengan tiga pemeriksaan:
 * 1. Saringan suara (vad_filter) menghapus ucapan pelan, jadi awalnya tidak dipakai. Kalau hasilnya hanya
 *    beberapa kata, diulang dengan saringan supaya derau tidak menjadi kalimat.
 * 2. Kalimat pendek yang waktunya jatuh di bagian hening dibuang.
 * 3. Whisper kadang melewatkan satu kalimat penuh. Kalau katanya terlalu sedikit untuk lamanya orang bicara,
 *    potongan dibagi dua dan dibaca ulang; yang dipakai adalah yang lebih lengkap.
 */
export async function transcribeChunk(run: RunWhisper, wav: ArrayBuffer, prompt: string): Promise<SpokenLine[]> {
  const pcm = new Int16Array(wav, 0, Math.floor(wav.byteLength / 2)).subarray(HEADER_SAMPLES);
  const ask = async (part: Int16Array, vad_filter: boolean) => {
    const segments = readOutput(await run({ audio: toBase64(part), language: "id", task: "transcribe", beam_size: 5, condition_on_previous_text: false, vad_filter, initial_prompt: prompt }));
    const speech = speechMap(part);
    return cleanLines(segments.filter((s) => s.end === undefined || wordCount([s]) >= FEW_WORDS || speechSeconds(speech, s.start, s.end) >= MIN_SPEECH));
  };

  const read = async (part: Int16Array) => {
    const lines = await ask(part, false);
    const words = wordCount(lines);
    return words > 0 && words < FEW_WORDS ? ask(part, true) : lines;
  };

  const lines = await read(pcm);
  const words = wordCount(lines);
  if (words < FEW_WORDS || pcm.length < SPLIT_FROM * SAMPLE_RATE || words >= speechSeconds(speechMap(pcm)) * SLOW_SPEECH) return lines;

  const middle = Math.round(quietestPoint(pcm, Math.floor(pcm.length * 0.3), Math.floor(pcm.length * 0.7)));
  const [first, second] = await Promise.all([read(pcm.subarray(0, middle)), read(pcm.subarray(middle))]);
  const again = [...first, ...second.map((l) => ({ ...l, start: l.start + middle / SAMPLE_RATE }))];
  return wordCount(again) >= words + MISSED_WORDS ? again : lines;
}
