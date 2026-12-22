import { describe, expect, it } from "vitest";
import { buildNotulen, formatTanggalPanjang, linesMentioning, notulenFileName, notulenToWordHtml, parseTranscript } from "./notulen";
import { emptyWorkplan, lastMeetingOnOrBefore, meetingDateFor } from "./workplan";
import type { IdeaSummary } from "./types";

const WHISPER = `TRANSKRIP LENGKAP — CORPORATE DEVELOPMENT
======================================================================

[10:25 - 10:31] Nah misalnya sekarang Mas Mojo, kamu masih megang motioncraft apa belum ya?
[21:28 - 21:52] Misal kemarin sempat ada tiba-tiba motioncraft di hold karena lagi fokus unisah.
[24:28 - 24:34] Jadi kita dari kamis jam 12 sampai jam 1 weekly.
`;

const SRT = `1
00:00:01,000 --> 00:00:04,000
Halo semua

2
01:02:03,500 --> 01:02:05,000
Progres UNISA sudah demo`;

function idea(over: Partial<IdeaSummary>): IdeaSummary {
  return {
    id: "x", title: "X", proposerName: "P", currentStage: "pelaksanaan", status: "aktif",
    bdId: "b", pmId: null, atasanId: "a", rag: null, updatedAt: "2026-12-01", createdAt: "2026-12-01",
    workplan: emptyWorkplan(), ...over,
  };
}

describe("transkrip", () => {
  it("membaca format Whisper [mm:ss - mm:ss] dan membuang garis pemisah", () => {
    const lines = parseTranscript(WHISPER);
    expect(lines[0]).toEqual({ time: null, text: "TRANSKRIP LENGKAP — CORPORATE DEVELOPMENT" });
    expect(lines[1]).toMatchObject({ time: "10:25" });
    expect(lines).toHaveLength(4);
  });

  it("membaca SRT (jam ditampilkan bila bukan 00)", () => {
    expect(parseTranscript(SRT)).toEqual([
      { time: "00:01", text: "Halo semua" },
      { time: "01:02:03", text: "Progres UNISA sudah demo" },
    ]);
  });

  it("baris yang menyebut proyek dicari tanpa peduli spasi", () => {
    const lines = parseTranscript(WHISPER);
    expect(linesMentioning(lines, "Motion Craft")).toHaveLength(2);
    expect(linesMentioning(lines, "UNISA")).toHaveLength(1);
  });
});

describe("notulen", () => {
  it("lengkap dengan tanggal, peserta, status, keputusan, kutipan, dan lampiran transkrip", () => {
    const md = buildNotulen({
      date: "2026-12-24",
      participants: "Mojo, Hilal",
      notetaker: "Riski",
      extraNotes: "Alat rekam meeting jadi ide baru.",
      sourceName: "rapat.txt",
      transcript: WHISPER,
      today: "2026-12-24",
      ideas: [
        idea({
          id: "m", title: "Motion Craft", onHold: true, picName: "Mojo", progressPct: 80,
          workplan: { ...emptyWorkplan(), decisions: [{ id: "d", on: "2026-12-24", decision: "hold", note: "fokus UNISA", by: "Atasan" }] },
        }),
        idea({ id: "u", title: "UNISA", currentStage: "pemantauan", picName: "Hilal" }),
        idea({ id: "s", title: "Susu Kuda", status: "selesai", currentStage: "selesai" }),
      ],
    });
    expect(md).toContain("**Tanggal:** Kamis, 24 Desember 2026");
    expect(md).toContain("**Peserta:** Mojo, Hilal");
    expect(md).toContain("| Motion Craft | Pelaksanaan | Mojo | 80% |");
    expect(md).toContain("**Keputusan rapat:** Hold — fokus UNISA (oleh Atasan)");
    expect(md).toContain("  - [10:25] Nah misalnya sekarang Mas Mojo");
    expect(md).toContain("- Motion Craft: Hold — fokus UNISA (oleh Atasan)");
    expect(md).toContain("- Belum ada keputusan: UNISA");
    expect(md).toContain("## 4. Catatan lain");
    expect(md).toContain("## Lampiran: Transkrip lengkap");
    expect(md).not.toContain("### Susu Kuda");
  });

  it("versi Word berisi judul, tabel, dan teks yang di-escape", () => {
    const html = notulenToWordHtml("# Judul\n\n| A | B |\n|---|---|\n| <x> | **y** |\n\n- satu\n  - dua", "Notulen");
    expect(html).toContain("<h1>Judul</h1>");
    expect(html).toContain("<td>&lt;x&gt;</td><td><b>y</b></td>");
    expect(html).toContain("<ul>\n<li>satu</li>\n<ul>\n<li>dua</li>\n</ul>\n</ul>");
    expect(notulenFileName("2026-12-24")).toBe("Notulen Weekly Corporate Development 2026-12-24");
    expect(formatTanggalPanjang("2026-12-24")).toBe("Kamis, 24 Desember 2026");
  });

  it("tanggal rapat: keputusan dicatat ke Kamis ini/berikutnya, notulen ke Kamis terakhir", () => {
    expect(meetingDateFor(new Date("2026-12-22T02:00:00Z"))).toBe("2026-12-24"); // Selasa
    expect(meetingDateFor(new Date("2026-12-24T09:00:00Z"))).toBe("2026-12-24"); // Kamis sore
    expect(lastMeetingOnOrBefore("2026-12-25")).toBe("2026-12-24");
    expect(lastMeetingOnOrBefore("2026-12-24")).toBe("2026-12-24");
    expect(lastMeetingOnOrBefore("2026-12-22")).toBe("2026-12-17");
  });
});
