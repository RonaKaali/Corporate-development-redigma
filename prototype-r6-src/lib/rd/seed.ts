/** Sample data for prototype r6 (loaded only via "Isi data contoh"): at least one project in every step 1-7, plus closed, archived, no-go and ditunda. */
import type { Brainstorm, Db, Identitas, Member, Phase, Project, ProjectType, Rag, Stage, Task } from "./types";
import { addDays, applyTemplate, todayStr } from "./domain";
import { PROJECT_TYPE_LABELS, UNSET_CATEGORY } from "./config";

const ORDER: Stage[] = ["ide", "wawancara", "pilih_brainstorm", "brainstorm_scqa", "acc_identitas", "perencanaan", "pengerjaan", "selesai"];

interface Spec {
  id: string;
  bigIdea: string;
  proposer: string;
  division: string;
  /** How far the project got. tidak_dilanjutkan uses `rejectedAt`. */
  stage: Stage;
  rejectedAt?: { step: 2 | 3 | 5; stage: Stage; reason: string };
  ditunda?: string;
  pmAcc?: boolean;
  name?: string;
  type?: ProjectType;
  bd?: string;
  pm?: string;
  atasan?: string;
  /** Days ago the idea came in. */
  age: number;
  /** For pengerjaan: how many phases fully done (0-3); `partial` marks the first deliverable of the next phase. */
  phasesDone?: number;
  partial?: boolean;
  rag?: Rag | null;
  late?: boolean;
  archived?: boolean;
  brainstormMode?: "upload" | "web";
}

const SEED_MEMBERS: Member[] = [
    { id: "m-bd1", name: "Dina Pratiwi", roles: ["bd"] },
    { id: "m-bd2", name: "Fajar Nugroho", roles: ["bd"] },
    { id: "m-pm1", name: "Raka Wibowo", roles: ["pm"] },
    { id: "m-pm2", name: "Sari Lestari", roles: ["pm", "anggota"] },
    { id: "m-at1", name: "Wulan Hapsari", roles: ["atasan"] },
    { id: "m-at2", name: "Hendra Gunawan", roles: ["atasan"] },
    { id: "m-an1", name: "Tono Saputra", roles: ["anggota"] },
    { id: "m-an2", name: "Maya Anggraini", roles: ["anggota"] },
];

export function emptyDb(): Db {
  return { version: 1, members: SEED_MEMBERS.map((m) => ({ ...m, roles: [...m.roles] })), projects: [] };
}

export function makeSeed(now: Date): Db {
  const today = todayStr(now);
  const members = SEED_MEMBERS.map((m) => ({ ...m, roles: [...m.roles] }));
  const daysAgo = (d: number, h = 0) => new Date(now.getTime() - (d * 24 + h) * 3600 * 1000).toISOString();

  function build(s: Spec): Project {
    const bd = s.bd ?? "m-bd1";
    const pm = s.pm ?? "m-pm1";
    const atasan = s.atasan ?? "m-at1";
    const reached = s.stage === "tidak_dilanjutkan" ? ORDER.indexOf(s.rejectedAt!.stage) : ORDER.indexOf(s.stage);
    const past = (st: Stage) => reached > ORDER.indexOf(st);
    const startDay = Math.max(1, s.age - 8);
    const t: Project["transitions"] = [{ from: null, to: "ide", at: daysAgo(s.age), byId: bd, note: "Ide masuk" }];
    const step = (from: Stage, to: Stage, d: number, by: string, note: string) => t.push({ from, to, at: daysAgo(d), byId: by, note });

    if (past("ide")) step("ide", "wawancara", s.age - 1, bd, "Mulai wawancara pengusul");
    const interview = past("wawancara")
      ? { notes: `Wawancara dengan ${s.proposer}: masalah nyata, sudah terjadi berulang. Pengusul siap jadi pengguna uji.`, date: addDays(today, -(s.age - 2)), byId: bd }
      : null;
    if (interview) step("wawancara", "pilih_brainstorm", s.age - 2, bd, "Wawancara selesai, lanjut");
    const brainstormAcc = past("pilih_brainstorm") ? { byId: atasan, at: daysAgo(s.age - 3) } : null;
    if (brainstormAcc) step("pilih_brainstorm", "brainstorm_scqa", s.age - 3, atasan, "ACC ke Brainstorm");
    let brainstorm: Brainstorm | null = null;
    if (past("brainstorm_scqa")) {
      const web = (s.brainstormMode ?? "web") === "web";
      brainstorm = {
        mode: web ? "web" : "upload",
        fileName: web ? "" : `SCQA-${s.id}.docx`,
        situation: web ? "Tim sudah menjalankan proses ini secara manual selama setahun." : "",
        complication: web ? "Volume naik 2x, proses manual mulai telat dan sering salah." : "",
        question: web ? "Bagaimana proses ini bisa jalan cepat tanpa menambah orang?" : "",
        answer: web ? "Bangun alat sederhana yang mengotomatiskan langkah paling sering." : "",
        pyramid: web
          ? { answer: "Otomatiskan langkah yang paling sering dalam 6 minggu.", reasons: ["Langkah itu makan 60% waktu tim.", "Kesalahan terbanyak terjadi di sana."], proofs: ["Log kerja 4 minggu terakhir.", "12 dari 20 keluhan klien bulan lalu."] }
          : { answer: "", reasons: [], proofs: [] },
        byId: bd,
        at: daysAgo(s.age - 4),
      };
      step("brainstorm_scqa", "acc_identitas", s.age - 4, bd, web ? "SCQA diisi di web" : `SCQA diunggah: SCQA-${s.id}.docx`);
    }
    const pmAcc = past("acc_identitas") || (s.stage === "acc_identitas" && s.pmAcc) ? { byId: atasan, at: daysAgo(s.age - 5) } : null;
    if (pmAcc) t.push({ from: "acc_identitas", to: "acc_identitas", at: daysAgo(s.age - 5), byId: atasan, note: "ACC atasan, PIC PM dipilih" });
    let identitas: Identitas | null = null;
    if (past("acc_identitas")) {
      identitas = {
        name: s.name ?? s.bigIdea,
        type: s.type ?? "alat_internal",
        goal: "Mengurangi waktu kerja manual minimal 50% dan dipakai rutin oleh tim pengusul.",
        picId: pm,
        proposer: s.proposer,
        divisions: `R&D, ${s.division}`,
        estimate: "10 minggu",
        budget: "Rp15.000.000",
        tools: "Laptop tim, akun API, server staging",
        workflow: ["Riset kebutuhan pengguna", "Rancang alur dan prototipe", "Bangun versi uji", "Uji coba dengan pengusul", "Serah terima dan evaluasi"],
        byId: bd,
        at: daysAgo(s.age - 6),
      };
      step("acc_identitas", "perencanaan", s.age - 6, bd, "Identitas proyek lengkap");
    }
    const tasks: Task[] = past("acc_identitas")
      ? [
          { id: `${s.id}-t1`, title: "Wawancara 5 calon pengguna", picId: pm, dueDate: addDays(today, -(s.age - 10)), status: past("perencanaan") ? "selesai" : "proses" },
          { id: `${s.id}-t2`, title: "Susun daftar fitur minimum", picId: "m-an1", dueDate: addDays(today, -(s.age - 14)), status: past("perencanaan") ? "selesai" : "belum" },
          { id: `${s.id}-t3`, title: "Siapkan akun dan server staging", picId: "m-an2", dueDate: addDays(today, 7), status: past("perencanaan") ? "proses" : "belum" },
        ]
      : [];
    let phases: Phase[] = [];
    if (past("perencanaan")) {
      step("perencanaan", "pengerjaan", startDay, pm, "Mulai pelaksanaan");
      phases = applyTemplate(addDays(today, -startDay), s.id);
      const doneCount = s.stage === "selesai" ? phases.length : (s.phasesDone ?? 0);
      phases.forEach((ph, i) => {
        ph.deliverables.forEach((d, j) => {
          if (i < doneCount || (s.partial && i === doneCount && j === 0)) {
            d.done = true;
            d.note = "Selesai, bukti di folder proyek.";
            d.doneAt = daysAgo(Math.max(0, startDay - 3 - i * 4), j);
            d.doneBy = pm;
          }
        });
      });
    }
    const closed = s.stage === "selesai";
    if (closed) step("pengerjaan", "selesai", 2, pm, "Proyek ditutup");
    if (s.stage === "tidak_dilanjutkan") {
      const r = s.rejectedAt!;
      t.push({ from: r.stage, to: "tidak_dilanjutkan", at: daysAgo(s.age - r.step), byId: r.step === 2 ? bd : atasan, note: r.reason });
    }
    if (s.ditunda) t.push({ from: s.stage, to: s.stage, at: daysAgo(s.age - 3), byId: atasan, note: `Ditunda: ${s.ditunda}` });

    const working = s.stage === "pengerjaan" || closed;
    const start = working ? addDays(today, -startDay) : addDays(today, -s.age);
    const target = s.late ? addDays(today, -3) : working && phases.length ? phases[phases.length - 1]!.targetDate : addDays(start, 90);
    return {
      id: s.id,
      title: identitas?.name ?? s.bigIdea.split("\n")[0]!.slice(0, 80),
      summary: s.bigIdea,
      proposer: s.proposer,
      bdId: bd,
      atasanId: atasan,
      picId: identitas?.picId ?? bd,
      pmId: pmAcc ? pm : null,
      category: identitas ? PROJECT_TYPE_LABELS[identitas.type] : UNSET_CATEGORY,
      priority: "sedang",
      prdStatus: s.ditunda || s.stage === "tidak_dilanjutkan" ? "ditunda" : closed ? "selesai" : s.stage === "pengerjaan" ? (["riset", "prototipe", "testing", "testing"] as const)[s.phasesDone ?? 0]! : "ide",
      startDate: start,
      targetDate: target,
      budgetRp: identitas ? 15000000 : null,
      memberIds: Array.from(new Set([bd, ...(pmAcc ? [pm] : []), ...(tasks.length ? ["m-an1", "m-an2"] : [])])),
      stage: s.stage,
      archived: !!s.archived,
      rag: s.rag ?? (working ? "hijau" : null),
      createdAt: daysAgo(s.age),
      idea: { bigIdea: s.bigIdea, proposer: s.proposer, division: s.division },
      interview,
      brainstormAcc,
      brainstorm,
      pmAcc,
      identitas,
      tasks,
      notulensi: [],
      rejection: s.rejectedAt ? { step: s.rejectedAt.step, reason: s.rejectedAt.reason, at: daysAgo(s.age - s.rejectedAt.step) } : null,
      phases,
      updates: [],
      weekly: [],
      escalations: [],
      scopeChanges: [],
      closing: closed
        ? { checklist: { serahTerima: true, ujiAkhir: true, targetVsAktual: true, pelajaran: true }, notes: "Target tercapai, alat dipakai rutin oleh tim pengusul.", closedById: pm, closedAt: daysAgo(2) }
        : null,
      transitions: t,
    };
  }

  const LONG =
    "Platform analisis sentimen media sosial untuk UMKM kuliner Nusantara supaya pemilik usaha tahu menu mana yang paling dibicarakan, keluhan apa yang paling sering muncul, dan kapan waktu terbaik untuk promosi, lengkap dengan ringkasan mingguan otomatis yang bisa dibaca di HP tanpa perlu paham data.";

  const projects: Project[] = [
    build({ id: "p-001", stage: "ide", age: 1, bigIdea: "Template konten Reels otomatis dari katalog produk klien", proposer: "Maya Anggraini", division: "Konten" }),
    build({ id: "p-002", stage: "wawancara", age: 4, bigIdea: "Dashboard pantau budget iklan semua klien dalam satu layar", proposer: "Tono Saputra", division: "Ads" }),
    build({ id: "p-003", stage: "pilih_brainstorm", age: 8, bigIdea: "Bot pengingat tagihan klien lewat WhatsApp", proposer: "Hendra Gunawan", division: "Finance" }),
    build({ id: "p-004", stage: "brainstorm_scqa", age: 12, bigIdea: LONG, proposer: "Sari Lestari", division: "Riset pasar" }),
    build({ id: "p-005", stage: "acc_identitas", age: 15, bigIdea: "Personalisasi email marketing otomatis per segmen pelanggan", proposer: "Dina Pratiwi", division: "CRM", brainstormMode: "upload" }),
    build({ id: "p-006", stage: "acc_identitas", pmAcc: true, pm: "m-pm2", age: 18, bigIdea: "Kalkulator harga paket jasa untuk tim sales", proposer: "Fajar Nugroho", division: "Sales", bd: "m-bd2" }),
    build({ id: "p-007", stage: "perencanaan", age: 22, bigIdea: "Asisten AI balas chat WhatsApp toko online klien", name: "AI WhatsApp Auto-Responder", type: "produk_jualan", proposer: "Dina Pratiwi", division: "Client Service" }),
    build({ id: "p-008", stage: "pengerjaan", age: 50, phasesDone: 0, rag: "merah", late: true, bigIdea: "Optimasi SEO otomatis untuk toko online klien", name: "Optimasi SEO Otomatis Toko Online", type: "sistem_proses", proposer: "Fajar Nugroho", division: "SEO", bd: "m-bd2", pm: "m-pm2" }),
    build({ id: "p-009", stage: "pengerjaan", age: 40, phasesDone: 1, partial: true, rag: "kuning", bigIdea: "Dashboard loyalitas pelanggan berbasis poin", name: "Dashboard Loyalitas Pelanggan Berbasis Poin", type: "produk_jualan", proposer: "Tono Saputra", division: "Produk" }),
    build({ id: "p-010", stage: "pengerjaan", age: 70, phasesDone: 2, bigIdea: "Program referral influencer mikro untuk klien F&B", name: "Program Referral Influencer Mikro", type: "produk_jualan", proposer: "Maya Anggraini", division: "Campaign" }),
    build({ id: "p-011", stage: "pengerjaan", age: 85, phasesDone: 3, bigIdea: "Checklist QC desain otomatis sebelum kirim ke klien", name: "QC Desain Otomatis", type: "alat_internal", proposer: "Sari Lestari", division: "Desain", pm: "m-pm2" }),
    build({ id: "p-012", stage: "selesai", age: 100, bigIdea: "Sistem manajemen inventaris gudang pintar", name: "Sistem Manajemen Inventaris Gudang Pintar", type: "sistem_proses", proposer: "Hendra Gunawan", division: "Operasional", bd: "m-bd2", pm: "m-pm2" }),
    build({ id: "p-013", stage: "selesai", age: 120, archived: true, bigIdea: "Kampanye iklan produk organik lokal", name: "Kampanye Iklan Produk Organik Lokal", type: "produk_jualan", proposer: "Dina Pratiwi", division: "Ads" }),
    build({ id: "p-014", stage: "tidak_dilanjutkan", age: 30, rejectedAt: { step: 2, stage: "wawancara", reason: "Kebutuhan sudah tertutup oleh tools langganan yang ada." }, bigIdea: "Chatbot layanan pelanggan umum untuk website", proposer: "Tono Saputra", division: "Support" }),
    build({ id: "p-015", stage: "pilih_brainstorm", ditunda: "Tunggu anggaran Q1 2027.", age: 26, bigIdea: "Aplikasi absensi lapangan dengan foto dan lokasi", proposer: "Hendra Gunawan", division: "HR", atasan: "m-at2" }),
  ];

  // Activity on running projects (dashboard timeline, RAG, escalation, notulensi).
  const byId = (id: string) => projects.find((p) => p.id === id)!;
  const p9 = byId("p-009");
  p9.updates = [
    { id: "p-009-u1", authorId: "m-pm1", body: "Memulai pengujian UI dengan pengguna terbatas.", at: daysAgo(1) },
    { id: "p-009-u2", authorId: "m-an1", body: "Menyelesaikan komponen tombol utama.", at: daysAgo(2) },
    { id: "p-009-u3", authorId: "m-pm1", body: "Rapat koordinasi dengan tim backend.", at: daysAgo(3) },
  ];
  p9.weekly = [{ id: "p-009-w1", weekStart: addDays(today, -9), summary: "Fokus menyelesaikan prototipe UI dan uji coba internal.", rag: "kuning", authorId: "m-pm1", at: daysAgo(5) }];
  p9.escalations = [{ id: "p-009-esc1", question: "Apakah anggaran tambahan disetujui untuk server staging?", askedById: "m-pm1", at: daysAgo(2), status: "terbuka", answer: "", answeredById: null }];
  p9.notulensi = [
    { id: "p-009-n1", date: addDays(today, -10), participants: "Raka Wibowo, Tono Saputra, Wulan Hapsari", summary: "Review hasil riset pengguna dan prioritas fitur.", decisions: "Fitur tukar poin masuk versi uji. Integrasi dompet digital ditunda.", byId: "m-pm1", at: daysAgo(10) },
    { id: "p-009-n2", date: addDays(today, -3), participants: "Raka Wibowo, tim backend", summary: "Koordinasi API poin dan jadwal uji.", decisions: "API siap Jumat. Uji dengan 20 pelanggan minggu depan.", byId: "m-pm1", at: daysAgo(3) },
  ];
  byId("p-008").updates = [
    { id: "p-008-u1", authorId: "m-pm2", body: "Kendala teknis pada API eksternal.", at: daysAgo(2) },
    { id: "p-008-u2", authorId: "m-pm2", body: "Memulai riset ulang modul NLP.", at: daysAgo(4) },
  ];
  byId("p-010").updates = [{ id: "p-010-u1", authorId: "m-pm1", body: "Evaluasi hasil kampanye uji minggu pertama.", at: daysAgo(1, 3) }];
  byId("p-011").updates = [{ id: "p-011-u1", authorId: "m-pm2", body: "Semua hasil wajib terpenuhi, siap ditutup.", at: daysAgo(2, 2) }];
  byId("p-007").notulensi = [
    { id: "p-007-n1", date: addDays(today, -1), participants: "Dina Pratiwi, Raka Wibowo", summary: "Pecah identitas proyek jadi tugas kecil.", decisions: "3 tugas awal, target uji internal 3 minggu.", byId: "m-pm1", at: daysAgo(1) },
  ];

  return { version: 1, members, projects };
}
