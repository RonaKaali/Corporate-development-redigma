import { describe, expect, it } from "vitest";
import { Chunker, MAX_SECONDS, SAMPLE_RATE, encodeWav, isSilent, joinWavs } from "./audio";

/** Nada dengan jeda hening di detik tertentu. */
function talk(seconds: number, gaps: [number, number][] = []): Float32Array {
  const x = new Float32Array(seconds * SAMPLE_RATE);
  for (let i = 0; i < x.length; i++) {
    const t = i / SAMPLE_RATE;
    x[i] = gaps.some(([a, b]) => t >= a && t < b) ? 0 : 0.2 * Math.sin(t * 1400);
  }
  return x;
}

describe("Chunker", () => {
  it("memotong di jeda bicara, bukan di tengah kata", () => {
    const chunks = new Chunker().push(talk(30, [[21, 21.6]]));
    expect(chunks).toHaveLength(1);
    const end = chunks[0].samples.length / SAMPLE_RATE;
    expect(end).toBeGreaterThan(21);
    expect(end).toBeLessThan(21.6);
  });

  it("tidak menghilangkan atau menggandakan suara, berapa pun ukuran bloknya", () => {
    const x = talk(95, [[20, 20.5], [44, 44.4]]);
    for (const size of [2048, 5000, x.length]) {
      const c = new Chunker();
      const chunks = [];
      for (let i = 0; i < x.length; i += size) chunks.push(...c.push(x.subarray(i, i + size)));
      const rest = c.flush();
      if (rest) chunks.push(rest);
      let at = 0;
      for (const k of chunks) {
        expect(k.start * SAMPLE_RATE).toBeCloseTo(at, 3);
        expect(k.samples.length).toBeLessThanOrEqual(MAX_SECONDS * SAMPLE_RATE);
        expect(k.samples[100]).toBe(x[at + 100]);
        at += k.samples.length;
      }
      expect(at).toBe(x.length);
    }
  });
});

describe("rekaman", () => {
  it("mengenali hening, dan tidak membuang ucapan pendek", () => {
    const x = new Float32Array(SAMPLE_RATE * 5);
    expect(isSilent(x)).toBe(true);
    x.set(talk(1).subarray(0, SAMPLE_RATE / 2), SAMPLE_RATE * 2);
    expect(isSilent(x)).toBe(false);
  });

  it("menyatukan potongan WAV menjadi satu berkas utuh", async () => {
    const joined = joinWavs([encodeWav(talk(1)), encodeWav(talk(2))]);
    const view = new DataView(await joined.arrayBuffer());
    expect(joined.size).toBe(44 + 3 * SAMPLE_RATE * 2);
    expect(view.getUint32(40, true)).toBe(3 * SAMPLE_RATE * 2);
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
  });
});
