import { describe, expect, it } from "vitest";
import { makeSeed } from "./seed";
import {
  addNotulensi,
  addTask,
  approveWithPm,
  closeProject,
  createIdea,
  decideBrainstorm,
  filterProjects,
  markDeliverable,
  setArchived,
  setTaskStatus,
  startInterview,
  startPelaksanaan,
  submitBrainstorm,
  submitIdentitas,
  submitInterview,
  addUpdate,
  setRag,
  type BrainstormInput,
  type IdentitasInput,
} from "./domain";
import { pipelineStageOf } from "./pipeline";
import type { Actor, Db, Result } from "./types";

const NOW = new Date("2026-12-02T09:00:00");
const bd: Actor = { memberId: "m-bd1", roles: ["bd"] };
const pm: Actor = { memberId: "m-pm1", roles: ["pm"] };
const atasan: Actor = { memberId: "m-at1", roles: ["atasan"] };
const anggota: Actor = { memberId: "m-an1", roles: ["anggota"] };

function ok<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r.value;
}
function fails<T>(r: Result<T>, field?: string): void {
  expect(r.ok).toBe(false);
  if (!r.ok && field) expect(r.field).toBe(field);
}
const stageOf = (db: Db, id: string) => db.projects.find((p) => p.id === id)!;

const WEB: BrainstormInput = {
  mode: "web",
  fileName: "",
  situation: "S",
  complication: "C",
  question: "Q",
  answer: "A",
  pyramidAnswer: "Jawaban",
  reasons: "Alasan 1\nAlasan 2",
  proofs: "Bukti 1",
};
const IDENT: IdentitasInput = {
  name: "Alat Uji",
  type: "alat_internal",
  goal: "Hemat waktu",
  picId: "m-pm1",
  proposer: "Maya",
  divisions: "R&D",
  estimate: "6 minggu",
  budget: "Rp5.000.000",
  tools: "Laptop",
  workflow: ["Riset", "Bangun", ""],
};

describe("Riski 7-step flow", () => {
  it("walks a new idea from step 1 to Tutup and archive", () => {
    let db = makeSeed(NOW);
    fails(createIdea(db, bd, { bigIdea: "", proposer: "Maya", division: "" }, NOW), "bigIdea");
    fails(createIdea(db, bd, { bigIdea: "Ide", proposer: " ", division: "" }, NOW), "proposer");
    const created = ok(createIdea(db, anggota, { bigIdea: "Generator caption otomatis\nuntuk klien F&B", proposer: "Maya", division: "Konten" }, NOW));
    db = created.db;
    const id = created.id;
    expect(id).toBe("p-101");
    expect(stageOf(db, id)).toMatchObject({ stage: "ide", title: "Generator caption otomatis", category: "Belum ditentukan" });
    expect(pipelineStageOf(stageOf(db, id))).toBe("inisiasi");

    fails(startInterview(db, anggota, id, NOW));
    db = ok(startInterview(db, bd, id, NOW));
    fails(submitInterview(db, bd, id, { notes: "", date: "2026-12-01" }, "lanjut", "", NOW), "notes");
    fails(submitInterview(db, bd, id, { notes: "ok", date: "2026-12-09" }, "lanjut", "", NOW), "date");
    db = ok(submitInterview(db, bd, id, { notes: "Masalah nyata", date: "2026-12-01" }, "lanjut", "", NOW));
    expect(stageOf(db, id).stage).toBe("pilih_brainstorm");

    fails(decideBrainstorm(db, bd, id, "acc", "", NOW));
    fails(decideBrainstorm(db, atasan, id, "tunda", "", NOW), "reason");
    db = ok(decideBrainstorm(db, atasan, id, "acc", "", NOW));
    expect(stageOf(db, id).stage).toBe("brainstorm_scqa");

    fails(submitBrainstorm(db, bd, id, { ...WEB, situation: "" }, NOW), "situation");
    fails(submitBrainstorm(db, bd, id, { ...WEB, reasons: " \n " }, NOW), "reasons");
    fails(submitBrainstorm(db, bd, id, { ...WEB, mode: "upload", fileName: "" }, NOW), "file");
    fails(submitBrainstorm(db, bd, id, { ...WEB, mode: "upload", fileName: "foto.png" }, NOW), "file");
    db = ok(submitBrainstorm(db, bd, id, WEB, NOW));
    expect(stageOf(db, id).brainstorm?.pyramid.reasons).toEqual(["Alasan 1", "Alasan 2"]);
    expect(stageOf(db, id).stage).toBe("acc_identitas");

    fails(submitIdentitas(db, bd, id, IDENT, NOW));
    fails(approveWithPm(db, atasan, id, "acc", "", "", NOW), "pmId");
    fails(approveWithPm(db, atasan, id, "acc", "m-bd1", "", NOW), "pmId");
    db = ok(approveWithPm(db, atasan, id, "acc", "m-pm1", "", NOW));
    expect(stageOf(db, id).pmId).toBe("m-pm1");
    fails(submitIdentitas(db, bd, id, { ...IDENT, type: "" }, NOW), "type");
    fails(submitIdentitas(db, bd, id, { ...IDENT, workflow: ["Satu"] }, NOW), "workflow");
    fails(submitIdentitas(db, pm, id, IDENT, NOW));
    db = ok(submitIdentitas(db, bd, id, IDENT, NOW));
    expect(stageOf(db, id)).toMatchObject({ stage: "perencanaan", title: "Alat Uji", category: "Alat internal", budgetRp: 5000000 });
    expect(stageOf(db, id).identitas?.workflow).toEqual(["Riset", "Bangun"]);
    expect(pipelineStageOf(stageOf(db, id))).toBe("perencanaan");

    fails(startPelaksanaan(db, pm, id, NOW));
    fails(addTask(db, pm, id, { title: "", picId: "m-an1", dueDate: "2026-12-10" }, NOW), "title");
    fails(addTask(db, bd, id, { title: "Tugas", picId: "m-an1", dueDate: "2026-12-10" }, NOW));
    db = ok(addTask(db, pm, id, { title: "Riset caption", picId: "m-an1", dueDate: "2026-12-10" }, NOW));
    const taskId = stageOf(db, id).tasks[0]!.id;
    db = ok(setTaskStatus(db, anggota, id, taskId, "proses", NOW));
    db = ok(startPelaksanaan(db, pm, id, NOW));
    const p7 = stageOf(db, id);
    expect(p7.stage).toBe("pengerjaan");
    expect(p7.phases.map((ph) => ph.title)).toEqual(["Riset", "Pengerjaan", "Evaluasi"]);
    expect(pipelineStageOf(p7)).toBe("eksekusi");

    db = ok(addUpdate(db, pm, id, "Hari pertama riset", NOW));
    db = ok(setRag(db, pm, id, "kuning", NOW));
    fails(addNotulensi(db, pm, id, { date: "2026-12-02", participants: "", summary: "s", decisions: "d" }, NOW), "participants");
    fails(addNotulensi(db, anggota, id, { date: "2026-12-02", participants: "a", summary: "s", decisions: "d" }, NOW));
    db = ok(addNotulensi(db, pm, id, { date: "2026-12-02", participants: "Tim", summary: "Kickoff", decisions: "Mulai riset" }, NOW));
    expect(stageOf(db, id).notulensi).toHaveLength(1);

    for (const ph of stageOf(db, id).phases) {
      for (const d of ph.deliverables) db = ok(markDeliverable(db, pm, id, ph.id, d.id, "Selesai", NOW));
      if (ph.title === "Pengerjaan") expect(pipelineStageOf(stageOf(db, id))).toBe("pemantauan");
    }
    expect(pipelineStageOf(stageOf(db, id))).toBe("pemantauan");
    const OK = { serahTerima: true, ujiAkhir: true, targetVsAktual: true, pelajaran: true };
    db = ok(closeProject(db, bd, id, OK, "Selesai", NOW));
    expect(pipelineStageOf(stageOf(db, id))).toBe("penutupan");
    db = ok(setArchived(db, pm, id, true, NOW));
    expect(stageOf(db, id).archived).toBe(true);
    expect(pipelineStageOf(stageOf(db, id))).toBe("penutupan");
  });

  it("upload mode keeps only the file name", () => {
    const db = makeSeed(NOW);
    const next = ok(submitBrainstorm(db, bd, "p-004", { ...WEB, mode: "upload", fileName: "SCQA isi.docx", situation: "" }, NOW));
    expect(stageOf(next, "p-004").brainstorm).toMatchObject({ mode: "upload", fileName: "SCQA isi.docx", situation: "" });
  });

  it("no-go at wawancara and tolak at step 3/5 end in Tidak dilanjutkan; tunda keeps the step", () => {
    const db = makeSeed(NOW);
    fails(submitInterview(db, bd, "p-002", { notes: "x", date: "2026-12-01" }, "no_go", "", NOW), "reason");
    const n = ok(submitInterview(db, bd, "p-002", { notes: "x", date: "2026-12-01" }, "no_go", "Sudah ada", NOW));
    expect(stageOf(n, "p-002")).toMatchObject({ stage: "tidak_dilanjutkan", rejection: { step: 2 } });
    const t = ok(decideBrainstorm(db, atasan, "p-003", "tunda", "Tunggu anggaran", NOW));
    expect(stageOf(t, "p-003")).toMatchObject({ stage: "pilih_brainstorm", prdStatus: "ditunda" });
    expect(pipelineStageOf(stageOf(t, "p-003"))).toBeNull();
    const back = ok(decideBrainstorm(t, atasan, "p-003", "acc", "", NOW));
    expect(stageOf(back, "p-003")).toMatchObject({ stage: "brainstorm_scqa", prdStatus: "ide" });
    const r = ok(approveWithPm(db, atasan, "p-005", "tolak", "", "Bukan prioritas", NOW));
    expect(stageOf(r, "p-005").rejection?.step).toBe(5);
  });

  it("list filter by step uses the stage", () => {
    const db = makeSeed(NOW);
    const list = filterProjects(db, { q: "", category: "", prdStatus: "", gate: "acc_identitas", archived: false });
    expect(list.map((p) => p.id).sort()).toEqual(["p-005", "p-006"]);
    const byType = filterProjects(db, { q: "", category: "Produk jualan", prdStatus: "", gate: "semua", archived: false });
    expect(byType.every((p) => p.category === "Produk jualan")).toBe(true);
  });
});
