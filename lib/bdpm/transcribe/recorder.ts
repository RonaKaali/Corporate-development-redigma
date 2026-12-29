import { Chunker, encodeWav, isSilent, joinWavs, rms, type AudioChunk } from "./audio";
import { CaptureError, decodeFile, openCapture, type Capture, type Source } from "./capture";
import { sendPart, type SendResult } from "./client";
import { clearAll, loadAll, savePart, saveSession, type SavedPart, type SavedSession } from "./store";
import { clock, formatLines } from "./text";

/**
 * Perekam rapat. Hidup di luar komponen React supaya rekaman tetap jalan
 * saat pengguna membuka menu lain selama rapat.
 */

export type Phase = "idle" | "starting" | "recording" | "paused" | "working" | "done" | "elsewhere";

export interface RecorderState {
  phase: Phase;
  scope: string | null;
  label: string;
  seconds: number;
  level: number;
  /** tidak ada suara selama beberapa detik */
  quiet: boolean;
  total: number;
  finished: number;
  failed: number;
  delivered: boolean;
  /** beberapa kalimat terakhir, untuk dilihat selama rapat */
  preview: string;
  notice: string | null;
  error: string | null;
}

interface Part extends SavedPart {
  state: "wait" | "send" | "ok" | "fail";
}

const IDLE: RecorderState = {
  phase: "idle", scope: null, label: "", seconds: 0, level: 0, quiet: false, total: 0, finished: 0, failed: 0,
  delivered: false, preview: "", notice: null, error: null,
};
const PARALLEL = 3;
const RETRY_MS = [2_000, 5_000, 15_000, 30_000, 60_000];
const QUIET_LEVEL = 0.002;
const QUIET_SECONDS = 8;
const PREVIEW_LINES = 4;
const LOCK = "bdpm-rekaman-meeting";
const LOCK_WAIT_MS = 3_000;
const FULL = "Penyimpanan browser penuh. Jangan tutup halaman ini sebelum transkrip selesai.";

export class MeetingRecorder {
  private state = IDLE;
  private readonly listeners = new Set<() => void>();
  private session: SavedSession | null = null;
  private parts: Part[] = [];
  private chunker = new Chunker();
  private capture: Capture | null = null;
  private halted = false;
  private quietFor = 0;
  private restored = false;
  private releaseLock: (() => void) | null = null;
  private wakeLock: { release(): Promise<void> } | null = null;
  /** naik setiap sesi dibuang, supaya jawaban yang terlambat diabaikan */
  private run = 0;

  constructor(private readonly send: (wav: Blob, prompt: string) => Promise<SendResult> = sendPart) {}

  readonly subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  readonly snapshot = (): RecorderState => this.state;
  readonly serverSnapshot = (): RecorderState => IDLE;

  private set(patch: Partial<RecorderState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  /** Lanjutkan rekaman yang tertinggal karena halaman tertutup. */
  async restore(): Promise<void> {
    if (this.restored) return;
    this.restored = true;
    const saved = await loadAll().catch(() => null);
    if (!saved || this.session || this.state.phase !== "idle") return;
    if (!(await this.lock())) {
      this.restored = false;
      this.set({ phase: "elsewhere" });
      return;
    }
    if (saved.parts.length === 0) {
      await this.discard();
      return;
    }
    this.session = { ...saved.session, ended: true };
    this.parts = saved.parts.map((p) => ({ ...p, state: p.lines ? "ok" : "wait" }));
    this.set({
      phase: "working", scope: saved.session.scope, label: saved.session.label, delivered: saved.session.delivered,
      seconds: await this.length(),
      notice: saved.session.ended ? null : "Rekaman sebelumnya terputus karena halaman tertutup. Yang sempat terekam dilanjutkan di sini.",
    });
    this.progress();
    this.pump();
  }

  async start(source: Source, scope: string, label: string, prompt: string): Promise<void> {
    if (!(await this.begin(scope, label, prompt))) return;
    const run = this.run;
    try {
      const capture = await openCapture(source, {
        block: (b) => this.onBlock(b),
        lost: (what) => {
          if (what === "mic") {
            this.set({ notice: "Mikrofon terputus, jadi rekaman dihentikan. Yang sudah terekam tetap aman." });
            void this.stop();
          } else this.set({ notice: "Suara laptop berhenti dibagikan. Sekarang hanya mikrofon yang direkam." });
        },
        interrupted: (yes) => this.set({ notice: yes ? "Rekaman terganggu aplikasi lain (misalnya telepon masuk)." : null }),
      });
      if (run !== this.run) return capture.close();
      this.capture = capture;
      this.set({ phase: "recording" });
      window.addEventListener("beforeunload", this.warn);
      document.addEventListener("visibilitychange", this.keepAwake);
      this.keepAwake();
    } catch (error) {
      await this.discard();
      this.set({ error: error instanceof CaptureError ? error.message : "Perekam tidak bisa dijalankan. Coba lagi." });
    }
  }

  async transcribeFile(file: File, scope: string, label: string, prompt: string): Promise<void> {
    if (!(await this.begin(scope, label, prompt))) return;
    const run = this.run;
    this.set({ notice: `Membaca "${file.name}"...` });
    try {
      const samples = await decodeFile(file);
      if (run !== this.run) return;
      for (const chunk of this.chunker.push(samples)) this.add(chunk);
      this.set({ seconds: this.chunker.seconds, notice: null });
      this.finish();
    } catch (error) {
      await this.discard();
      this.set({ error: error instanceof CaptureError ? error.message : "File tidak bisa dibaca. Coba file lain." });
    }
  }

  private async begin(scope: string, label: string, prompt: string): Promise<boolean> {
    if (this.state.phase !== "idle" && this.state.phase !== "elsewhere") return false;
    this.set({ ...IDLE, phase: "starting", scope, label });
    if (!(await this.lock())) {
      this.set({ ...IDLE, phase: "elsewhere" });
      return false;
    }
    this.chunker = new Chunker();
    this.quietFor = 0;
    this.halted = false;
    this.session = { scope, label, startedAt: new Date().toISOString(), prompt, ended: false, delivered: false };
    await clearAll().then(() => this.saveSession()).catch(() => this.set({ notice: FULL }));
    return true;
  }

  pause() {
    if (this.state.phase === "recording") this.set({ phase: "paused", level: 0, quiet: false });
  }

  resume() {
    this.quietFor = 0;
    if (this.state.phase === "paused") this.set({ phase: "recording" });
  }

  async stop(): Promise<void> {
    if (this.state.phase !== "recording" && this.state.phase !== "paused") return;
    this.closeCapture();
    this.finish();
  }

  /** Coba lagi bagian yang gagal. */
  retry() {
    this.halted = false;
    for (const p of this.parts) if (p.state === "fail") p.state = "wait";
    this.set({ error: null });
    this.progress();
    this.pump();
  }

  /** Teks lengkap berikut penanda bagian yang belum berhasil. */
  text(): string {
    return this.parts
      .map((p) => (p.lines ? formatLines(p.lines.map((l) => ({ ...l, start: l.start + p.start }))) : `[${clock(p.start)}] (bagian ini belum berhasil ditranskrip)`))
      .filter(Boolean)
      .join("\n");
  }

  audio(): Blob {
    return joinWavs(this.parts.map((p) => p.wav));
  }

  startedAt(): string {
    return this.session?.startedAt ?? new Date().toISOString();
  }

  markDelivered() {
    if (!this.session) return;
    this.session.delivered = true;
    const partial = this.state.phase === "working";
    this.set({ delivered: true, ...(partial ? { notice: "Yang masuk baru sebagian. Setelah semua bagian selesai, kosongkan kotaknya lalu tekan Masukkan lagi." } : {}) });
    void this.saveSession().catch(() => undefined);
  }

  /** Hapus rekaman dan transkripnya dari browser ini. */
  async discard(): Promise<void> {
    this.run++;
    this.closeCapture();
    this.session = null;
    this.parts = [];
    this.chunker = new Chunker();
    await clearAll().catch(() => undefined);
    this.releaseLock?.();
    this.releaseLock = null;
    this.set(IDLE);
  }

  private onBlock(block: Float32Array) {
    if (this.state.phase !== "recording") return;
    const before = this.chunker.seconds;
    for (const chunk of this.chunker.push(block)) this.add(chunk);
    const level = rms(block);
    this.quietFor = level < QUIET_LEVEL ? this.quietFor + this.chunker.seconds - before : 0;
    this.set({ seconds: this.chunker.seconds, level, quiet: this.quietFor > QUIET_SECONDS });
  }

  private finish() {
    const rest = this.chunker.flush();
    if (rest) this.add(rest);
    if (this.session) this.session.ended = true;
    void this.saveSession().catch(() => undefined);
    this.set({ phase: "working", level: 0, quiet: false });
    this.progress();
    this.pump();
  }

  private add(chunk: AudioChunk) {
    const silent = isSilent(chunk.samples);
    const part: Part = { index: this.parts.length, start: chunk.start, wav: encodeWav(chunk.samples), lines: silent ? [] : null, state: silent ? "ok" : "wait" };
    this.parts.push(part);
    this.persist(part);
    this.progress();
    this.pump();
  }

  private persist({ index, start, wav, lines }: Part) {
    void savePart({ index, start, wav, lines }).catch(() => this.set({ notice: FULL }));
  }

  private pump() {
    if (this.halted) return;
    let active = this.parts.filter((p) => p.state === "send").length;
    for (const part of this.parts) {
      if (active >= PARALLEL) return;
      if (part.state !== "wait") continue;
      active++;
      part.state = "send";
      void this.work(part);
    }
  }

  private async work(part: Part) {
    const run = this.run;
    for (let attempt = 0; ; attempt++) {
      const result = await this.send(part.wav, this.session?.prompt ?? "");
      if (run !== this.run) return;
      if (result.kind === "ok") {
        part.lines = result.lines;
        part.state = "ok";
        this.persist(part);
        break;
      }
      if (result.kind === "stop") {
        this.halted = true;
        part.state = "fail";
        this.set({ error: result.message });
        break;
      }
      if (attempt >= RETRY_MS.length) {
        part.state = "fail";
        this.set({ error: "Ada bagian yang belum berhasil ditranskrip. Cek internet, lalu tekan Coba lagi. Rekaman tetap aman di sini." });
        break;
      }
      await new Promise((r) => setTimeout(r, RETRY_MS[attempt]));
      if (run !== this.run) return;
    }
    this.progress();
    this.pump();
  }

  private progress() {
    const finished = this.parts.filter((p) => p.state === "ok").length;
    const total = this.parts.length;
    const working = this.state.phase === "working";
    this.set({
      total,
      finished,
      // Saat berhenti total, bagian yang masih menunggu juga perlu dicoba lagi.
      failed: this.parts.filter((p) => p.state === "fail" || (this.halted && p.state === "wait")).length,
      preview: this.text().split("\n").slice(-PREVIEW_LINES).filter((l) => !l.endsWith("(bagian ini belum berhasil ditranskrip)")).join("\n"),
      ...(working && finished === total ? { phase: "done" as const, error: null } : {}),
    });
  }

  private async length(): Promise<number> {
    const last = this.parts[this.parts.length - 1];
    return last ? last.start + (last.wav.size - 44) / 32_000 : 0;
  }

  private async saveSession() {
    if (this.session) await saveSession({ ...this.session });
  }

  private closeCapture() {
    this.capture?.close();
    this.capture = null;
    if (typeof window === "undefined") return;
    window.removeEventListener("beforeunload", this.warn);
    document.removeEventListener("visibilitychange", this.keepAwake);
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
  }

  private readonly warn = (e: BeforeUnloadEvent) => e.preventDefault();

  /** Layar HP tidak boleh mati sendiri selama merekam. */
  private readonly keepAwake = () => {
    if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
    navigator.wakeLock.request("screen").then((l) => (this.wakeLock = l), () => undefined);
  };

  /** Hanya satu tab yang boleh memegang rekaman. Ditunggu sebentar karena halaman yang baru dimuat ulang belum langsung melepasnya. */
  private lock(): Promise<boolean> {
    if (this.releaseLock || !navigator.locks) return Promise.resolve(true);
    return new Promise((resolve) => {
      navigator.locks
        .request(LOCK, { signal: AbortSignal.timeout(LOCK_WAIT_MS) }, () => {
          resolve(true);
          return new Promise<void>((release) => (this.releaseLock = release));
        })
        .catch(() => resolve(false));
    });
  }
}

export const meetingRecorder = new MeetingRecorder();
