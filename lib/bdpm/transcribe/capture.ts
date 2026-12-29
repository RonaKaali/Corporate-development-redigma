import { SAMPLE_RATE } from "./audio";

/** Pengambilan suara: mikrofon, suara laptop (meeting online), atau berkas rekaman. */

export type Source = "mic" | "online";

export class CaptureError extends Error {}

export interface Capture {
  close(): void;
}

const BLOCK = 2048;
const WORKLET = `
class Perekam extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${BLOCK}); this.n = 0; }
  process(inputs) {
    const ch = inputs[0];
    const len = ch.length ? ch[0].length : 128;
    for (let i = 0; i < len; i++) {
      let s = 0;
      for (const c of ch) s += c[i];
      this.buf[this.n++] = ch.length ? s / ch.length : 0;
      if (this.n === ${BLOCK}) { this.port.postMessage(this.buf); this.buf = new Float32Array(${BLOCK}); this.n = 0; }
    }
    return true;
  }
}
registerProcessor("perekam", Perekam);`;

export const canCaptureOnline = (): boolean =>
  typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function" && !/Android|iPhone|iPad/i.test(navigator.userAgent);

function micMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Mikrofon belum diizinkan. Klik ikon gembok di sebelah alamat web, izinkan Mikrofon, lalu coba lagi.";
  if (name === "NotFoundError") return "Mikrofon tidak ditemukan. Pasang mikrofon atau headset, lalu coba lagi.";
  if (name === "NotReadableError") return "Mikrofon sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.";
  return "Mikrofon tidak bisa dibuka. Pakai Chrome atau Edge versi terbaru.";
}

async function laptopAudio(): Promise<MediaStream> {
  let stream: MediaStream;
  try {
    // systemAudio belum ada di tipe bawaan TypeScript.
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, systemAudio: "include" } as DisplayMediaStreamOptions);
  } catch {
    throw new CaptureError("Berbagi suara dibatalkan. Pilih tab atau layar meeting, lalu coba lagi.");
  }
  if (stream.getAudioTracks().length === 0) {
    stream.getTracks().forEach((t) => t.stop());
    throw new CaptureError("Suara meeting belum ikut. Saat memilih tab atau layar, nyalakan pilihan \"Bagikan juga audio\".");
  }
  stream.getVideoTracks().forEach((t) => (t.enabled = false));
  return stream;
}

export async function openCapture(source: Source, on: { block: (b: Float32Array) => void; lost: (what: "mic" | "laptop") => void; interrupted: (yes: boolean) => void }): Promise<Capture> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CaptureError("Browser ini tidak bisa merekam. Pakai Chrome atau Edge versi terbaru.");
  const streams: MediaStream[] = [];
  let context: AudioContext | null = null;
  let closed = false;
  const close = () => {
    closed = true;
    streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    if (context && context.state !== "closed") void context.close();
  };
  try {
    // Pemilih layar harus dibuka lebih dulu, selagi klik pengguna masih dihitung.
    if (source === "online") streams.push(await laptopAudio());
    try {
      streams.push(
        await navigator.mediaDevices.getUserMedia({
          // Peredam bising browser ikut membuang suara orang yang duduk jauh.
          audio: { channelCount: 1, echoCancellation: source === "online", noiseSuppression: false, autoGainControl: true },
        }),
      );
    } catch (error) {
      throw new CaptureError(micMessage(error));
    }
    context = new AudioContext({ sampleRate: SAMPLE_RATE });
    const ctx = context;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const node = new AudioWorkletNode(ctx, "perekam", { numberOfOutputs: 1 });
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      if (!closed) on.block(e.data);
    };
    streams.forEach((s) => ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(node));
    // Keluaran node ini hening; disambungkan supaya browser terus memprosesnya.
    node.connect(ctx.destination);
    streams.forEach((s, i) => {
      const what = source === "online" && i === 0 ? "laptop" : "mic";
      s.getAudioTracks()[0].addEventListener("ended", () => {
        if (!closed) on.lost(what);
      });
    });
    ctx.onstatechange = () => {
      if (closed) return;
      on.interrupted(ctx.state !== "running");
      if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
    };
    await ctx.resume();
    return { close };
  } catch (error) {
    close();
    if (error instanceof CaptureError) throw error;
    throw new CaptureError("Perekam tidak bisa dijalankan di browser ini. Pakai Chrome atau Edge versi terbaru.");
  }
}

const MAX_FILE_BYTES = 500_000_000;

/** Berkas rekaman (m4a, mp3, wav, ogg, webm, mp4) → suara mono 16 kHz. */
export async function decodeFile(file: File): Promise<Float32Array> {
  if (file.size > MAX_FILE_BYTES) throw new CaptureError("File terlalu besar (paling besar 500 MB). Kirim versi suaranya saja, bukan video.");
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new CaptureError("File ini tidak bisa dibaca sebagai suara. Yang bisa: .m4a, .mp3, .wav, .ogg, .webm, atau .mp4.");
  }
  const mono = audio.getChannelData(0);
  for (let c = 1; c < audio.numberOfChannels; c++) {
    const other = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += other[i];
  }
  if (audio.numberOfChannels > 1) for (let i = 0; i < mono.length; i++) mono[i] /= audio.numberOfChannels;
  return mono;
}
