import { describe, expect, it } from "vitest";
import { createDemoApi, type DemoStorage } from "./demo-api";
import { isOk } from "./api";

function fakeStorage(): DemoStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
  };
}

describe("demo API lokal", () => {
  it("dashboard seed berisi proyek Corporate Development dengan PIC/progress yang diketahui", async () => {
    const api = createDemoApi(fakeStorage());
    const res = await api.dashboard();
    expect(isOk(res)).toBe(true);
    if (!isOk(res)) return;
    expect(res.ideas.map((i) => i.title)).toEqual([
      "Motion Craft", "Pondok Pesantren", "UNISA", "TikTok Ads Scrape", "Susu Kuda", "VITAMI", "THREADS",
      "Alat rekam meeting",
    ]);
    const byTitle = Object.fromEntries(res.ideas.map((i) => [i.title, i]));
    expect(byTitle["Motion Craft"]).toMatchObject({ picName: "Mojo", progressPct: 80, currentStage: "pelaksanaan", onHold: true });
    expect(byTitle["Pondok Pesantren"]).toMatchObject({ picName: "Riski", progressPct: 75 });
    expect(byTitle["UNISA"]).toMatchObject({ picName: "Hilal & Mojo", progressPct: 80 });
    expect(byTitle["TikTok Ads Scrape"]).toMatchObject({ picName: "Hilal", progressPct: 90 });
    expect(byTitle["Susu Kuda"]).toMatchObject({ picName: "Rifqi", progressPct: 100, status: "selesai" });
    // weekly + keputusan menunggu tersedia untuk halaman Weekly
    expect(res.weekly?.length).toBeGreaterThan(0);
    expect(res.openEscalations?.length).toBeGreaterThan(0);
  });

  it("createIdea + updateIdea field objective persisten di storage yang sama", async () => {
    const storage = fakeStorage();
    const api = createDemoApi(storage);
    const created = await api.createIdea({
      title: "Ide uji demo",
      summary: "Ringkasan uji",
      proposer: { name: "Pengusul Uji", contact: "uji@contoh.local" },
      picName: "Mojo", projectKind: "alat_internal", priority: "tinggi",
      targetOn: "2027-01-31", involvedDivisions: ["Corporate Development"], recipientUser: "Tim sales",
    });
    expect(isOk(created)).toBe(true);
    if (!isOk(created)) return;
    expect(created.idea).toMatchObject({ currentStage: "wawancara", picName: "Mojo", projectKind: "alat_internal" });

    const updated = await api.updateIdea(created.idea.id, { progressPct: 140, onHold: true, startsOn: "2026-12-18" });
    expect(isOk(updated)).toBe(true);
    if (!isOk(updated)) return;
    expect(updated.idea.progressPct).toBe(100); // dijepit 0–100
    expect(updated.idea.onHold).toBe(true);

    // instance baru dengan storage sama membaca data yang sama (persist localStorage)
    const api2 = createDemoApi(storage);
    const reread = await api2.getIdea(created.idea.id);
    expect(isOk(reread)).toBe(true);
    if (isOk(reread)) expect(reread.idea).toMatchObject({ title: "Ide uji demo", onHold: true, startsOn: "2026-12-18" });
  });

  it("transisi tahap sederhana jalan dan konflik terdeteksi", async () => {
    const api = createDemoApi(fakeStorage());
    const dash = await api.dashboard();
    if (!isOk(dash)) throw new Error("dashboard gagal");
    const vitami = dash.ideas.find((i) => i.title === "VITAMI");
    if (!vitami) throw new Error("VITAMI tidak ada");
    const moved = await api.transition(vitami.id, {
      decision: "go", toStage: "saring", expectedFromStage: "wawancara",
    });
    expect(isOk(moved)).toBe(true);
    if (isOk(moved)) expect(moved.idea.currentStage).toBe("saring");

    const conflict = await api.transition(vitami.id, {
      decision: "go", toStage: "validasi_scqa", expectedFromStage: "wawancara",
    });
    expect(conflict.status).toBe("conflict");
  });

  it("weekly report baru muncul di dashboard weekly", async () => {
    const api = createDemoApi(fakeStorage());
    const dash = await api.dashboard();
    if (!isOk(dash)) throw new Error("dashboard gagal");
    const pondok = dash.ideas.find((i) => i.title === "Pondok Pesantren");
    if (!pondok) throw new Error("Pondok Pesantren tidak ada");
    const added = await api.addWeeklyReport(pondok.id, {
      weekStart: "2026-12-21", done: "Uji selesai", next: "Uji berikutnya", blockers: "",
    });
    expect(isOk(added)).toBe(true);
    const dash2 = await api.dashboard();
    if (!isOk(dash2)) throw new Error("dashboard gagal");
    const entry = dash2.weekly?.find((w) => w.ideaId === pondok.id);
    expect(entry?.report.done).toBe("Uji selesai");
  });

  it("id tidak dikenal mengembalikan not_found, bukan crash", async () => {
    const api = createDemoApi(fakeStorage());
    expect((await api.getIdea("tidak-ada")).status).toBe("not_found");
    expect((await api.board("tidak-ada")).status).toBe("not_found");
    expect((await api.monitoring("tidak-ada")).status).toBe("not_found");
  });

  it("board/monitoring/closing/eskalasi dasar berfungsi di demo", async () => {
    const api = createDemoApi(fakeStorage());
    const dash = await api.dashboard();
    if (!isOk(dash)) throw new Error("dashboard gagal");
    const unisa = dash.ideas.find((i) => i.title === "UNISA");
    if (!unisa) throw new Error("UNISA tidak ada");
    expect(isOk(await api.addTask(unisa.id, { title: "Task uji", status: "jalan" }))).toBe(true);
    expect(isOk(await api.board(unisa.id))).toBe(true);
    expect(isOk(await api.monitoring(unisa.id))).toBe(true);
    expect(isOk(await api.createEscalation(unisa.id, { question: "Keputusan uji?" }))).toBe(true);
    expect(isOk(await api.saveClosing(unisa.id, { handoverNotes: "Serah ke Data IT (contoh)" }))).toBe(true);
    expect(isOk(await api.signOff(unisa.id))).toBe(true);
  });
});

describe("demo API: rencana kerja (workplan)", () => {
  function storage(): DemoStorage & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
  }

  it("seed Motion Craft punya alur kerja berurutan dan alasan hold", async () => {
    const api = createDemoApi(storage());
    const res = await api.getIdea("demo-motion-craft");
    if (!isOk(res)) throw new Error("gagal");
    const wp = res.idea.workplan!;
    expect(wp.steps.map((s) => s.title)).toEqual([
      "Observasi kompetitor", "Duplikat semua video kompetitor", "Buat web", "UI/UX", "Produk demo", "Penentuan harga",
    ]);
    expect(wp.steps.filter((s) => s.done)).toHaveLength(2);
    expect(wp.holdReason).toContain("UNISA");
  });

  it("updateIdea menyimpan workplan utuh dan dibaca ulang dari storage yang sama", async () => {
    const st = storage();
    const api = createDemoApi(st);
    const got = await api.getIdea("demo-threads");
    if (!isOk(got)) throw new Error("gagal");
    const wp = { ...got.idea.workplan!, objectiveStatement: "Satu objektif saja", budgetRp: 500000 };
    const saved = await api.updateIdea("demo-threads", { workplan: wp });
    expect(isOk(saved)).toBe(true);
    const again = await createDemoApi(st).getIdea("demo-threads");
    if (!isOk(again)) throw new Error("gagal");
    expect(again.idea.workplan).toMatchObject({ objectiveStatement: "Satu objektif saja", budgetRp: 500000 });
  });

  it("data demo lama v1 tetap dipakai, lalu dilengkapi workplan seed dan ide seed baru", async () => {
    const st = storage();
    st.setItem("bdpm-demo-v1", JSON.stringify({
      version: 1, counter: 150,
      ideas: [{
        id: "demo-motion-craft", title: "Motion Craft (diubah user)", summary: "x", currentStage: "pelaksanaan",
        status: "aktif", bdId: "a", pmId: null, atasanId: "a", rag: null, createdAt: "2026-12-18", updatedAt: "2026-12-18",
        proposer: { id: "p", name: "P", contact: "c", organization: null, notes: null },
        interviews: [], scqa: null, programDoc: null, transitions: [], sprints: [], backlog: [], tasks: [], risks: [],
        weeklyReports: [], costEntries: [], scopeChanges: [], escalations: [], closing: {}, ragOverride: null, rejectionNotice: null,
      }],
    }));
    const api = createDemoApi(st);
    const res = await api.dashboard();
    if (!isOk(res)) throw new Error("gagal");
    expect(res.ideas[0].title).toBe("Motion Craft (diubah user)");
    expect(res.ideas[0].workplan?.steps.length).toBe(6);
    expect(res.ideas.some((i) => i.title === "Alat rekam meeting")).toBe(true);
    expect(JSON.parse(st.getItem("bdpm-demo-v1")!).version).toBe(2);
  });
});

describe("mode demo mengikuti aturan server (temuan 29 Des 2026)", () => {
  const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

  it("proyek tidak bisa ditutup sebelum dipakai user dan diserahkan ke Data IT", async () => {
    const api = createDemoApi(box());
    const go = { decision: "go" as const, toStage: "penutupan" as const, expectedFromStage: "pemantauan" as const };
    expect((await api.transition("demo-unisa", go)).status).toBe("ok");
    const close = { decision: "close" as const, toStage: "selesai" as const, expectedFromStage: "penutupan" as const };
    expect(await api.transition("demo-unisa", close)).toMatchObject({ status: "criteria_unmet", missing: ["handover.used_by_user", "handover.maintenance_to_data_it"] });
  });

  it("isian dokumen program bisa dikosongkan", async () => {
    const api = createDemoApi(box());
    await api.saveProgramDoc("demo-threads", { problem: "lama", costEstimateRp: 5 });
    expect(await api.saveProgramDoc("demo-threads", { problem: "", costEstimateRp: null })).toMatchObject({ programDoc: { problem: "", costEstimateRp: null } });
  });

  it("risiko bisa ditutup dan catatan bisa dihapus", async () => {
    const api = createDemoApi(box());
    const added = await api.addRisk("demo-threads", { description: "r", impact: "rendah", mitigation: "", status: "terbuka" });
    if (added.status !== "ok") throw new Error("gagal");
    expect(await api.updateRisk("demo-threads", added.risk.id, { status: "tertutup" })).toMatchObject({ risk: { description: "r", status: "tertutup" } });
    expect(await api.deleteRisk("demo-threads", added.risk.id)).toEqual({ status: "ok" });
    expect(await api.board("demo-threads")).toMatchObject({ risks: [] });
  });
});
