/**
 * Potong suara rapat menjadi bagian pendek untuk Whisper.
 * Whisper membaca paling lama 30 detik sekaligus. Potongan di tengah kata membuat
 * kata itu salah dengar, jadi batasnya dicari di titik paling hening.
 */

export const SAMPLE_RATE = 16_000;
const MIN_SECONDS = 18;
export const MAX_SECONDS = 28;
const QUIET_WINDOW = SAMPLE_RATE * 0.3;
const HOP = SAMPLE_RATE * 0.02;
/** Di bawah ini dianggap hening: mikrofon mati atau ruangan kosong. */
const SILENCE_LEVEL = 0.0015;
export const WAV_HEADER = 44;

export interface AudioChunk {
  /** detik sejak awal rekaman */
  start: number;
  samples: Float32Array;
}

/** Posisi sampel di tengah jendela paling hening antara `from` dan `to`. */
export function quietestPoint(samples: ArrayLike<number>, from: number, to: number): number {
  const energy: number[] = [];
  for (let i = from; i + HOP <= to; i += HOP) {
    let sum = 0;
    for (let j = i; j < i + HOP; j++) sum += samples[j] * samples[j];
    energy.push(sum);
  }
  const width = Math.round(QUIET_WINDOW / HOP);
  if (energy.length < width) return to;
  let running = 0;
  for (let i = 0; i < width; i++) running += energy[i];
  let best = running;
  let at = 0;
  for (let i = width; i < energy.length; i++) {
    running += energy[i] - energy[i - width];
    if (running < best) {
      best = running;
      at = i - width + 1;
    }
  }
  return from + at * HOP + QUIET_WINDOW / 2;
}

export class Chunker {
  private readonly buffer = new Float32Array(SAMPLE_RATE * MAX_SECONDS);
  private used = 0;
  private emitted = 0;

  get seconds(): number {
    return (this.emitted + this.used) / SAMPLE_RATE;
  }

  push(block: Float32Array): AudioChunk[] {
    const out: AudioChunk[] = [];
    let offset = 0;
    while (offset < block.length) {
      const take = Math.min(block.length - offset, this.buffer.length - this.used);
      this.buffer.set(block.subarray(offset, offset + take), this.used);
      this.used += take;
      offset += take;
      if (this.used === this.buffer.length) out.push(this.cut(quietestPoint(this.buffer, SAMPLE_RATE * MIN_SECONDS, this.used)));
    }
    return out;
  }

  /** Sisa suara di akhir rekaman. */
  flush(): AudioChunk | null {
    return this.used > 0 ? this.cut(this.used) : null;
  }

  private cut(at: number): AudioChunk {
    const chunk = { start: this.emitted / SAMPLE_RATE, samples: this.buffer.slice(0, at) };
    this.buffer.copyWithin(0, at, this.used);
    this.used -= at;
    this.emitted += at;
    return chunk;
  }
}

export function rms(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

/** True bila tidak ada 0,1 detik pun yang bersuara. Whisper suka mengarang kalimat dari rekaman hening. */
export function isSilent(samples: Float32Array): boolean {
  const step = SAMPLE_RATE / 10;
  for (let i = 0; i < samples.length; i += step) {
    if (rms(samples.subarray(i, i + step)) > SILENCE_LEVEL) return false;
  }
  return true;
}

export function wavHeader(dataBytes: number): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(WAV_HEADER));
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  return view.buffer as ArrayBuffer;
}

/** WAV 16-bit mono 16 kHz. */
export function encodeWav(samples: Float32Array): Blob {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  return new Blob([wavHeader(pcm.byteLength), pcm], { type: "audio/wav" });
}

/** Satukan potongan WAV buatan `encodeWav` menjadi satu rekaman utuh. */
export function joinWavs(parts: readonly Blob[]): Blob {
  const data = parts.map((p) => p.slice(WAV_HEADER));
  return new Blob([wavHeader(data.reduce((n, p) => n + p.size, 0)), ...data], { type: "audio/wav" });
}

/** Untuk tiap 0,1 detik: ada ucapan atau tidak. Ucapan = tidak jauh lebih pelan dari suara terkeras di potongan itu. */
export function speechMap(samples: ArrayLike<number>): boolean[] {
  const step = SAMPLE_RATE / 10;
  const levels: number[] = [];
  for (let i = 0; i + step <= samples.length; i += step) {
    let sum = 0;
    for (let j = i; j < i + step; j++) sum += samples[j] * samples[j];
    levels.push(Math.sqrt(sum / step));
  }
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.9)] ?? 0;
  return levels.map((l) => loud > 0 && l > loud * 0.25);
}

export const speechSeconds = (map: readonly boolean[], from = 0, to = Infinity): number =>
  map.slice(Math.max(0, Math.floor(from * 10)), to === Infinity ? undefined : Math.ceil(to * 10)).filter(Boolean).length / 10;
