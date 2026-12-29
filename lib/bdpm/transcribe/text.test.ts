import { describe, expect, it, vi } from "vitest";
import { parseTranscript } from "../notulen";
import { SAMPLE_RATE, encodeWav } from "./audio";
import { readOutput, transcribeChunk, type RunWhisper, type WhisperInput } from "./engine";
import { cleanLines, formatLines, namesPrompt } from "./text";

const line = (text: string, start = 0) => ({ start, text });

describe("teks transkrip", () => {
  it("bisa dibaca pembuat notulen, termasuk rapat lebih dari satu jam", () => {
    const text = formatLines([line("Selamat siang", 1.4), line("Motion Craft sampai mana?", 3725)]);
    expect(text).toBe("[00:01] Selamat siang\n[1:02:05] Motion Craft sampai mana?");
    expect(parseTranscript(text)).toEqual([
      { time: "00:01", text: "Selamat siang" },
      { time: "1:02:05", text: "Motion Craft sampai mana?" },
    ]);
  });

  it("membuang kalimat karangan dan pengulangan macet, bukan ucapan wajar", () => {
    const kept = cleanLines(["Terima kasih telah menonton!", "Terima kasih.", "Iya.", "Iya.", "Iya.", "Iya.", " ", "Lanjut."].map((t) => line(t)));
    expect(kept.map((l) => l.text)).toEqual(["Terima kasih.", "Iya.", "Iya.", "Lanjut."]);
  });

  it("petunjuk nama tidak dobel dan tidak kepanjangan", () => {
    expect(namesPrompt(["Mojo", " Mojo ", "", "Motion Craft"])).toBe("Rapat Corporate Development Redigma membahas Mojo, Motion Craft.");
    expect(namesPrompt(Array.from({ length: 200 }, (_, i) => `Proyek nomor ${i}`)).length).toBeLessThanOrEqual(500);
  });
});

describe("transcribeChunk", () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `kata${i}`).join(" ");
  const speech = (seconds: number) => encodeWav(new Float32Array(seconds * SAMPLE_RATE).fill(0.2)).arrayBuffer();
  const say = (text: string) => ({ segments: [{ start: 0, text }] });

  it("cukup sekali panggil kalau ucapannya lengkap", async () => {
    const run = vi.fn<RunWhisper>(async () => say(words(50)));
    expect(await transcribeChunk(run, await speech(20), "p")).toEqual([line(words(50))]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toMatchObject({ language: "id", vad_filter: false, initial_prompt: "p" });
  });

  it("memeriksa ulang dengan saringan suara kalau hanya beberapa kata", async () => {
    const run = vi.fn(async (i: WhisperInput) => (i.vad_filter ? { segments: [], text: "" } : say("Terima kasih.")));
    expect(await transcribeChunk(run, await speech(20), "p")).toEqual([]);
  });

  it("membaca ulang dua paruh kalau ada kalimat yang terlewat, dan waktunya tetap benar", async () => {
    const run = vi.fn<RunWhisper>(async () => say(words(15))).mockResolvedValueOnce(say(words(12)));
    const lines = await transcribeChunk(run, await speech(20), "p");
    expect(run).toHaveBeenCalledTimes(3);
    expect(lines).toHaveLength(2);
    expect(lines[1].start).toBeGreaterThan(5);
    expect(lines[1].start).toBeLessThan(15);
  });

  it("membuang kalimat pendek yang muncul saat hening, dan mempertahankan yang benar diucapkan", async () => {
    const x = new Float32Array(20 * SAMPLE_RATE).fill(0.2, 0, 15 * SAMPLE_RATE);
    const run = vi.fn<RunWhisper>(async () => ({
      segments: [
        { start: 0, end: 13, text: words(40) },
        { start: 13, end: 14, text: "Terima kasih." },
        { start: 16, end: 19, text: "Terima kasih banyak." },
      ],
    }));
    const lines = await transcribeChunk(run, await encodeWav(x).arrayBuffer(), "p");
    expect(lines.map((l) => l.text)).toEqual([words(40), "Terima kasih."]);
  });

  it("tetap memakai hasil pertama kalau pembacaan ulang tidak lebih lengkap", async () => {
    const run = vi.fn<RunWhisper>(async () => say(words(6))).mockResolvedValueOnce(say(words(12)));
    expect(await transcribeChunk(run, await speech(20), "p")).toEqual([line(words(12))]);
  });

  it("menolak bentuk jawaban yang tidak dikenal, bukan diam-diam kosong", () => {
    expect(() => readOutput({ halo: 1 })).toThrow();
    expect(readOutput({ transcription_info: { text: "halo" } })).toEqual([line("halo")]);
  });
});
