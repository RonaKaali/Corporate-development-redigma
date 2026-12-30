import type { ApiResult, BdpmApi } from "./api";
import type * as T from "./types";
import { STAGES } from "./types";
import { handoverMissing, normalizeWorkplan, todayWib } from "./workplan";

/**
 * API mode demo lokal (NEXT_PUBLIC_BDPM_DEMO=1).
 * Seluruh data adalah DATA CONTOH untuk melihat & menilai dashboard lokal
 * tanpa Supabase. Tersimpan hanya di localStorage browser ini.
 * Mode asli (HTTP/Supabase) tidak memakai file ini sama sekali.
 */

const STORAGE_KEY = "bdpm-demo-v1";
export const DEMO_USER_ID = "demo-corporate-development";

export interface DemoStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface StoredIdea extends T.ProjectObjective {
  id: string;
  title: string;
  summary: string;
  proposer: T.Proposer;
  currentStage: T.Stage;
  status: T.IdeaStatus;
  bdId: string;
  pmId: string | null;
  atasanId: string;
  rag: T.RagColor | null;
  createdAt: string;
  updatedAt: string;
  interviews: T.Interview[];
  scqa: T.Scqa | null;
  programDoc: T.ProgramDoc | null;
  transitions: T.StageTransition[];
  sprints: T.Sprint[];
  backlog: T.BacklogItem[];
  tasks: T.Task[];
  risks: T.Risk[];
  weeklyReports: T.WeeklyReport[];
  costEntries: T.CostEntry[];
  scopeChanges: T.ScopeChange[];
  escalations: T.Escalation[];
  closing: T.Closing;
  ragOverride: { color: T.RagColor | null; reason: string } | null;
  rejectionNotice: T.RejectionNotice | null;
}

interface DemoState {
  version: 1 | 2;
  counter: number;
  ideas: StoredIdea[];
  notulen?: T.NotulenFull[];
  followUps?: T.FollowUp[];
}

const MEMBERS: T.Member[] = [
  { userId: DEMO_USER_ID, email: "demo@contoh.local", displayName: "Demo Corporate Development", roles: ["bd", "pm", "atasan"] },
  { userId: "demo-mojo", email: "mojo@contoh.local", displayName: "Mojo", roles: ["pm"] },
  { userId: "demo-riski", email: "riski@contoh.local", displayName: "Riski", roles: ["pm"] },
  { userId: "demo-hilal", email: "hilal@contoh.local", displayName: "Hilal", roles: ["pm"] },
  { userId: "demo-rifqi", email: "rifqi@contoh.local", displayName: "Rifqi", roles: ["pm"] },
  { userId: "demo-atasan", email: "atasan@contoh.local", displayName: "Atasan (contoh)", roles: ["atasan"] },
];

const ACTOR: T.Actor = {
  userId: DEMO_USER_ID,
  email: "demo@contoh.local",
  displayName: "Demo Corporate Development",
  roles: ["bd", "pm", "atasan"],
};

const emptyClosing = (): T.Closing => ({
  handoverNotes: null, finalTestResult: null, targetVsActual: null, lessons: null,
  mentoringPlan: null, mentoringPicId: null, preparedBy: null, signedOffBy: null, signedOffAt: null,
});

type SeedInput = Partial<StoredIdea> & Pick<StoredIdea, "id" | "title" | "summary" | "currentStage" | "picName" | "progressPct">;

function seedIdea(input: SeedInput): StoredIdea {
  const now = "2026-12-18T03:00:00.000Z";
  return {
    proposer: { id: `pengusul-${input.id}`, name: "Corporate Development (contoh)", contact: "demo@contoh.local", organization: "Redigma (contoh)", notes: "Data contoh mode demo lokal." },
    status: "aktif",
    bdId: DEMO_USER_ID, pmId: DEMO_USER_ID, atasanId: DEMO_USER_ID,
    rag: "hijau", createdAt: now, updatedAt: now,
    interviews: [], scqa: null, programDoc: null, transitions: [], sprints: [], backlog: [],
    tasks: [], risks: [], weeklyReports: [], costEntries: [], scopeChanges: [], escalations: [],
    closing: emptyClosing(), ragOverride: null, rejectionNotice: null,
    projectKind: null, startsOn: null, targetOn: null, involvedDivisions: [],
    recipientUser: null, priority: null, onHold: false,
    ...input,
    workplan: normalizeWorkplan(input.workplan),
  };
}

/** Langkah alur kerja contoh (urutan dari transkrip: observasi kompetitor … penentuan harga). */
function steps(titles: string[], doneCount: number, doneOn = "2026-12-10"): T.WorkplanStep[] {
  return titles.map((title, i) => ({ id: `langkah-${i + 1}`, title, done: i < doneCount, doneOn: i < doneCount ? doneOn : null }));
}

function update(id: string, on: string, note: string, by: string): T.WorkplanUpdate {
  return { id, on, note, by };
}

function weekly(id: string, done: string, next: string, blockers: string): T.WeeklyReport {
  return { id, weekStart: "2026-12-14", done, next, blockers, demoable: "Contoh untuk weekly Kamis 12.00–13.00." };
}

/** Ide dari transkrip: alat rekam meeting yang langsung jadi notulen (ide terpisah, belum dikerjakan). */
const MEETING_RECORDER_SEED: SeedInput = {
  id: "demo-alat-rekam-meeting", title: "Alat rekam meeting", picName: null, progressPct: null,
  currentStage: "wawancara", projectKind: "alat_internal", priority: null,
  involvedDivisions: ["Corporate Development"], recipientUser: null,
  summary: "Ide dari meeting 17 Des: aplikasi di laptop yang merekam tiap meeting lalu langsung muncul catatannya. Masih di list ide (data contoh mode demo).",
  workplan: { ...normalizeWorkplan(null), ideaSource: "Meeting Corporate Development 17 Des 2026", ideaReceivedBy: "Corporate Development (contoh)" },
};

/** Seed proyek Corporate Development. Nama/PIC/progress dari data user; sisanya contoh. */
function seedState(): DemoState {
  const ideas: StoredIdea[] = [
    seedIdea({
      id: "demo-motion-craft", title: "Motion Craft", picName: "Mojo", progressPct: 80,
      currentStage: "pelaksanaan", projectKind: "produk_jualan", priority: "tinggi", onHold: true,
      startsOn: "2026-11-24", targetOn: "2026-12-31",
      involvedDivisions: ["Corporate Development", "Advertiser (contoh)"], recipientUser: "Tim sales / advertiser (contoh)",
      summary: "Produk motion untuk kebutuhan jualan. Contoh seed demo: proyek ini ditandai Hold agar terlihat di tracker dan weekly (kasus hold yang harus terkomunikasi).",
      workplan: normalizeWorkplan({
        ideaSource: "Contoh: obrolan tim Corporate Development", ideaReceivedBy: "Contoh: Mojo",
        clarity: {
          objective: "Contoh: website pelatihan motion graphic untuk dijual.",
          source: "Contoh: pengamatan kompetitor kelas motion online.",
          provenElsewhere: "Contoh: sudah ada kompetitor yang menjual kelas serupa.",
          userNeed: "Contoh: fokus jualan, bukan solusi masalah divisi.",
        },
        objectiveStatement: "Contoh: menjual kelas motion graphic lewat website sendiri.",
        budgetRp: 3000000,
        people: [{ division: "Advertiser", name: "Contoh: (belum ditentukan)" }, { division: "CS", name: "Contoh: (belum ditentukan)" }],
        steps: steps(["Observasi kompetitor", "Duplikat semua video kompetitor", "Buat web", "UI/UX", "Produk demo", "Penentuan harga"], 2),
        updates: [update("upd-motion-1", "2026-12-12", "Contoh: duplikat video kompetitor selesai.", "Mojo")],
        holdReason: "Contoh: sementara fokus UNISA dulu, Motion Craft ditahan.",
        holdDecidedBy: "Atasan (contoh)", holdSince: "2026-12-15",
        decisions: [{ id: "keputusan-motion-1", on: "2026-12-17", decision: "hold", note: "Contoh: fokus UNISA dulu.", by: "Atasan (contoh)" }],
      }),
      weeklyReports: [weekly("wr-motion-1", "Contoh: materi motion utama selesai.", "Contoh: putuskan lanjut atau tetap hold di weekly.", "Contoh: menunggu keputusan prioritas.")],
      escalations: [{
        id: "esc-motion-1", ideaId: "demo-motion-craft",
        question: "Contoh keputusan menunggu: Motion Craft lanjut, stop, atau tetap hold minggu ini?",
        requestedBy: DEMO_USER_ID, assigneeId: DEMO_USER_ID, status: "terbuka",
        decision: null, decidedAt: null, createdAt: "2026-12-17T03:00:00.000Z",
      }],
    }),
    seedIdea({
      id: "demo-pondok-pesantren", title: "Pondok Pesantren", picName: "Riski", progressPct: 75,
      currentStage: "pelaksanaan", projectKind: "produk_jualan", priority: "sedang",
      startsOn: "2026-11-24", targetOn: "2027-01-15",
      involvedDivisions: ["Corporate Development", "CS (contoh)"], recipientUser: "Tim sales (contoh)",
      summary: "Proyek Pondok Pesantren (data contoh mode demo).",
      weeklyReports: [weekly("wr-pondok-1", "Contoh: progres pengerjaan berjalan.", "Contoh: lanjutkan tahap berikutnya.", "Contoh: tidak ada blocker.")],
    }),
    seedIdea({
      id: "demo-unisa", title: "UNISA", picName: "Hilal & Mojo", progressPct: 80,
      currentStage: "pemantauan", projectKind: "alat_internal", priority: "tinggi", rag: "kuning",
      startsOn: "2026-11-17", targetOn: "2026-12-30",
      involvedDivisions: ["Corporate Development", "Data IT (contoh)"], recipientUser: "Pengguna UNISA (contoh)",
      summary: "UNISA WhatsApp Hub (data contoh mode demo); tahap pemantauan 1–2 minggu sebelum tutup/serah maintenance.",
      workplan: normalizeWorkplan({
        objectiveStatement: "Contoh: dipakai tim UNISA untuk promosi kampus & info mahasiswa baru.",
        people: [{ division: "Data IT", name: "Contoh: (penerima maintenance)" }],
        steps: steps(["Kebutuhan user UNISA", "Bangun aplikasi", "Demo ke user", "Pantau 1–2 minggu"], 3),
        updates: [update("upd-unisa-1", "2026-12-16", "Contoh: demo ke user selesai, mulai pemantauan.", "Hilal")],
        handover: { demoToUserOn: "2026-12-14", usedByUser: false, maintenanceToDataIt: false, notes: "Contoh: tunggu laporan pemakaian dari user." },
      }),
      weeklyReports: [weekly("wr-unisa-1", "Contoh: pemantauan pemakaian berjalan.", "Contoh: siapkan serah terima bila stabil.", "Contoh: menunggu koneksi pihak ketiga.")],
    }),
    seedIdea({
      id: "demo-tiktok-ads-scrape", title: "TikTok Ads Scrape", picName: "Hilal", progressPct: 90,
      currentStage: "pelaksanaan", projectKind: "alat_internal", priority: "sedang",
      startsOn: "2026-11-24", targetOn: "2026-12-29",
      involvedDivisions: ["Corporate Development", "Advertiser (contoh)"], recipientUser: "Advertiser (contoh)",
      summary: "Alat scrape iklan TikTok untuk advertiser (data contoh mode demo).",
      workplan: normalizeWorkplan({
        objectiveStatement: "Contoh: advertiser TikTok cukup memantau dari satu dashboard.",
        people: [{ division: "Advertiser", name: "Contoh: (user penerima)" }],
        repoUrl: "https://github.com/RonaKaali/Cortex-Dna-Studio",
        updates: [
          update("upd-tiktok-1", "2026-12-17", "Contoh: uji akhir data iklan per jam.", "Hilal"),
          update("upd-tiktok-2", "2026-12-11", "Contoh: sinkron data biaya iklan.", "Hilal"),
        ],
      }),
      weeklyReports: [weekly("wr-tiktok-1", "Contoh: hampir selesai, uji akhir.", "Contoh: serahkan ke user penerima.", "Contoh: tidak ada blocker.")],
    }),
    seedIdea({
      id: "demo-susu-kuda", title: "Susu Kuda", picName: "Rifqi", progressPct: 100,
      currentStage: "selesai", status: "selesai", projectKind: "produk_jualan", priority: "sedang",
      startsOn: "2026-11-10", targetOn: "2026-12-10",
      involvedDivisions: ["Corporate Development", "Tim sales (contoh)"], recipientUser: "Tim sales (contoh)",
      summary: "Selesai dan sudah diserah ke user/tim sales (data contoh mode demo).",
      closing: { ...emptyClosing(), handoverNotes: "Contoh: sudah diserah ke tim sales; maintenance bukan di Corporate Development." },
    }),
    seedIdea({
      id: "demo-vitami", title: "VITAMI", picName: null, progressPct: null,
      currentStage: "wawancara", projectKind: null, priority: null,
      involvedDivisions: ["Corporate Development"], recipientUser: null,
      summary: "Ide VITAMI masuk list ide; inisiasi/wawancara kelayakan belum selesai (data contoh mode demo).",
      workplan: normalizeWorkplan({
        ideaSource: "Contoh: brand VITAMI butuh akun TikTok animasi anak", ideaReceivedBy: "Contoh: Corporate Development",
        clarity: { objective: "Contoh: naikkan brand awareness VITAMI lewat motion.", source: "", provenElsewhere: "", userNeed: "" },
      }),
    }),
    seedIdea({
      id: "demo-threads", title: "THREADS", picName: null, progressPct: null,
      currentStage: "saring", projectKind: "sistem", priority: "rendah",
      startsOn: "2026-12-15", targetOn: null,
      involvedDivisions: ["Corporate Development"], recipientUser: "Tim konten (contoh)",
      summary: "Ide THREADS sedang disaring kelayakannya (data contoh mode demo).",
    }),
    seedIdea(MEETING_RECORDER_SEED),
  ];
  return { version: 2, counter: 100, ideas };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function defaultStorage(): DemoStorage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    return null;
  }
  return null;
}

const BOARD: T.Stage[] = STAGES.slice(0, 9) as T.Stage[];

function allowedActions(idea: StoredIdea): T.AllowedAction[] {
  if (idea.status !== "aktif") return [];
  const idx = BOARD.indexOf(idea.currentStage);
  if (idx < 0) return [];
  const role: T.Role = idx <= 3 ? "bd" : "pm";
  const actions: T.AllowedAction[] = [];
  if (idea.currentStage === "penutupan") {
    actions.push({ decision: "close", toStage: "selesai", role: "atasan", needsReason: false, criteriaKey: "closing_signed" });
  } else if (idx < BOARD.length - 1) {
    actions.push({ decision: "go", toStage: BOARD[idx + 1], role, needsReason: false, criteriaKey: null });
  }
  if (idx > 0) actions.push({ decision: "return", toStage: BOARD[idx - 1], role, needsReason: true, criteriaKey: null });
  actions.push({ decision: "no_go", toStage: "tidak_dilanjutkan", role: "atasan", needsReason: true, criteriaKey: null });
  return actions;
}

function summaryOf(idea: StoredIdea): T.IdeaSummary {
  return {
    id: idea.id, title: idea.title, proposerName: idea.proposer.name,
    currentStage: idea.currentStage, status: idea.status,
    bdId: idea.bdId, pmId: idea.pmId, atasanId: idea.atasanId, rag: idea.rag,
    updatedAt: idea.updatedAt, createdAt: idea.createdAt,
    projectKind: idea.projectKind ?? null, startsOn: idea.startsOn ?? null, targetOn: idea.targetOn ?? null,
    involvedDivisions: [...(idea.involvedDivisions ?? [])], recipientUser: idea.recipientUser ?? null,
    priority: idea.priority ?? null, onHold: idea.onHold ?? false,
    progressPct: idea.progressPct ?? null, picName: idea.picName ?? null,
    workplan: normalizeWorkplan(idea.workplan),
  };
}

function detailOf(idea: StoredIdea): T.IdeaDetail {
  const planned = idea.costEntries.filter((c) => c.kind === "rencana").reduce((a, c) => a + c.amountRp, 0);
  const actual = idea.costEntries.filter((c) => c.kind === "realisasi").reduce((a, c) => a + c.amountRp, 0);
  const lateDays = lateDaysOf(idea);
  const computed: T.RagColor = idea.rag ?? "hijau";
  return {
    ...summaryOf(idea),
    summary: idea.summary,
    proposer: clone(idea.proposer),
    interviews: clone(idea.interviews),
    scqa: clone(idea.scqa),
    programDoc: clone(idea.programDoc),
    latestTransition: idea.transitions.length ? clone(idea.transitions[idea.transitions.length - 1]) : null,
    allowedActions: allowedActions(idea),
    ragView: {
      computed, override: idea.ragOverride?.color ?? null,
      overrideReason: idea.ragOverride?.reason ?? null,
      effective: idea.ragOverride?.color ?? computed,
      lateDays, costPct: planned > 0 ? Math.round((actual / planned) * 100) : null,
      reasons: lateDays > 0 ? [`terlambat ${lateDays} hari dari tanggal target (contoh)`] : [],
    },
    rejectionNotice: clone(idea.rejectionNotice),
  };
}

function lateDaysOf(idea: StoredIdea): number {
  if (!idea.targetOn || idea.status !== "aktif") return 0;
  const target = new Date(`${idea.targetOn}T00:00:00Z`).getTime();
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((today - target) / 86400000));
}

/**
 * Data demo lama (v1, 18 Des) tetap dipakai: perubahan user dipertahankan,
 * contoh rencana kerja seed diisi untuk proyek yang belum punya, dan ide seed baru ditambahkan.
 */
function upgradeV1(old: DemoState): DemoState {
  const fresh = seedState();
  const freshById = new Map(fresh.ideas.map((i) => [i.id, i]));
  const ideas: StoredIdea[] = old.ideas.map((idea) => ({
    ...idea,
    workplan: idea.workplan ? normalizeWorkplan(idea.workplan) : normalizeWorkplan(freshById.get(idea.id)?.workplan),
  }));
  for (const seed of fresh.ideas) {
    if (!ideas.some((i) => i.id === seed.id)) ideas.push(seed);
  }
  return { version: 2, counter: old.counter, ideas };
}

export function createDemoApi(storage: DemoStorage | null = defaultStorage()): BdpmApi {
  let state: DemoState | null = null;

  const load = (): DemoState => {
    if (state) return state;
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoState;
        if (parsed && (parsed.version === 1 || parsed.version === 2) && Array.isArray(parsed.ideas)) {
          state = parsed.version === 1 ? upgradeV1(parsed) : parsed;
          if (parsed.version === 1) save();
          return state;
        }
      }
    } catch {
      // data demo rusak -> mulai dari seed contoh lagi
    }
    state = seedState();
    save();
    return state;
  };
  const save = () => {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // localStorage penuh/ditolak: demo tetap jalan in-memory
    }
  };
  const nextId = (prefix: string) => `${prefix}-${++load().counter}`;
  const find = (id: string) => load().ideas.find((i) => i.id === id);
  const ok = <P,>(payload: P): ApiResult<P> => ({ status: "ok", ...payload });
  const notFound = <P,>(): ApiResult<P> => ({ status: "not_found" });
  const touch = (idea: StoredIdea) => { idea.updatedAt = new Date().toISOString(); save(); };

  type ChildList = "sprints" | "backlog" | "tasks" | "risks" | "weeklyReports" | "costEntries";
  const drop = (id: string, list: ChildList, childId: string): ApiResult<object> => {
    const idea = find(id);
    const rows: { id: string }[] | undefined = idea?.[list];
    const at = rows?.findIndex((row) => row.id === childId) ?? -1;
    if (!idea || !rows || at < 0) return { status: "not_found" };
    rows.splice(at, 1);
    touch(idea);
    return { status: "ok" };
  };
  function edit<P>(id: string, list: ChildList, childId: string, input: object, key: string): ApiResult<P> {
    const idea = find(id);
    const rows: { id: string }[] | undefined = idea?.[list];
    const row = rows?.find((item) => item.id === childId);
    if (!idea || !row) return { status: "not_found" };
    Object.assign(row, Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
    touch(idea);
    return { status: "ok", [key]: clone(row) } as unknown as ApiResult<P>;
  }

  return {
    async me() { return ok({ actor: clone(ACTOR) }); },
    async members(role) {
      return ok({ members: clone(role ? MEMBERS.filter((m) => m.roles.includes(role)) : MEMBERS) });
    },
    async dashboard() {
      const ideas = load().ideas;
      const byStage = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<T.Stage, number>;
      const byStatus: Record<T.IdeaStatus, number> = { aktif: 0, tidak_dilanjutkan: 0, selesai: 0 };
      const byRag: Record<T.RagColor, number> = { hijau: 0, kuning: 0, merah: 0 };
      const costByMonth = new Map<string, T.MonthlyCost>();
      for (const idea of ideas) {
        byStage[idea.currentStage] += 1;
        byStatus[idea.status] += 1;
        if (idea.rag) byRag[idea.rag] += 1;
        for (const c of idea.costEntries) {
          const month = c.period.slice(0, 7);
          const row = costByMonth.get(month) ?? { month, plannedRp: 0, actualRp: 0 };
          if (c.kind === "rencana") row.plannedRp += c.amountRp; else row.actualRp += c.amountRp;
          costByMonth.set(month, row);
        }
      }
      const weekly = ideas
        .filter((i) => i.weeklyReports.length > 0)
        .map((i) => ({
          ideaId: i.id,
          report: clone([...i.weeklyReports].sort((a, b) => b.weekStart.localeCompare(a.weekStart))[0]),
        }));
      const openEscalations = ideas.flatMap((i) => i.escalations.filter((e) => e.status === "terbuka").map((e) => clone(e)));
      return ok({
        byStage, byStatus, byRag,
        monthlyCost: [...costByMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
        ideas: ideas.map(summaryOf), weekly, openEscalations,
      });
    },
    async listIdeas(q) {
      const ideas = load().ideas.filter(
        (i) => (!q?.stage || i.currentStage === q.stage) && (!q?.status || i.status === q.status),
      );
      return ok({ ideas: ideas.map(summaryOf) });
    },
    async createIdea(input) {
      const proposer: T.Proposer = "id" in input.proposer
        ? { id: input.proposer.id, name: "Pengusul (contoh)", contact: "demo@contoh.local", organization: null, notes: null }
        : {
            id: nextId("pengusul"), name: input.proposer.name, contact: input.proposer.contact,
            organization: input.proposer.organization ?? null, notes: input.proposer.notes ?? null,
          };
      const idea = seedIdea({
        id: nextId("demo-ide"), title: input.title, summary: input.summary,
        currentStage: "wawancara", picName: input.picName ?? null, progressPct: input.progressPct ?? null,
        proposer, atasanId: input.atasanId ?? DEMO_USER_ID,
        projectKind: input.projectKind ?? null, startsOn: input.startsOn ?? null, targetOn: input.targetOn ?? null,
        involvedDivisions: input.involvedDivisions ?? [], recipientUser: input.recipientUser ?? null,
        priority: input.priority ?? null, onHold: input.onHold ?? false,
        workplan: normalizeWorkplan(input.workplan),
      });
      load().ideas.unshift(idea);
      save();
      return ok({ idea: detailOf(idea) });
    },
    async getIdea(id) {
      const idea = find(id);
      return idea ? ok({ idea: detailOf(idea) }) : notFound();
    },
    async updateIdea(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      if (input.expectedUpdatedAt !== undefined && input.expectedUpdatedAt !== idea.updatedAt) return { status: "conflict" };
      if (input.title !== undefined) idea.title = input.title;
      if (input.summary !== undefined) idea.summary = input.summary;
      if (input.pmId !== undefined) idea.pmId = input.pmId;
      if (input.atasanId !== undefined) idea.atasanId = input.atasanId;
      if (input.projectKind !== undefined) idea.projectKind = input.projectKind;
      if (input.startsOn !== undefined) idea.startsOn = input.startsOn;
      if (input.targetOn !== undefined) idea.targetOn = input.targetOn;
      if (input.involvedDivisions !== undefined) idea.involvedDivisions = input.involvedDivisions;
      if (input.recipientUser !== undefined) idea.recipientUser = input.recipientUser;
      if (input.priority !== undefined) idea.priority = input.priority;
      if (input.onHold !== undefined) idea.onHold = input.onHold;
      if (input.progressPct !== undefined) {
        idea.progressPct = input.progressPct == null ? null : Math.min(100, Math.max(0, input.progressPct));
      }
      if (input.picName !== undefined) idea.picName = input.picName;
      if (input.workplan !== undefined) idea.workplan = normalizeWorkplan(input.workplan);
      touch(idea);
      return ok({ idea: detailOf(idea) });
    },
    async deleteIdea(id) {
      const s = load();
      const before = s.ideas.length;
      s.ideas = s.ideas.filter((i) => i.id !== id);
      if (s.ideas.length === before) return notFound();
      save();
      return ok({ deleted: id });
    },
    async transitions(id) {
      const idea = find(id);
      return idea ? ok({ transitions: clone(idea.transitions) }) : notFound();
    },
    async transition(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      if (input.expectedFromStage !== idea.currentStage) {
        return { status: "conflict", currentStage: idea.currentStage };
      }
      const allowed = allowedActions(idea);
      const action = allowed.find((a) => a.decision === input.decision && a.toStage === input.toStage);
      if (!action && input.decision !== "escalate") return { status: "illegal_transition", allowed };
      if (input.decision === "close" && input.toStage === "selesai") {
        const missing = handoverMissing(normalizeWorkplan(idea.workplan).handover);
        if (missing.length > 0) return { status: "criteria_unmet", missing };
      }
      const from = idea.currentStage;
      const transition: T.StageTransition = {
        id: nextId("transisi"), ideaId: idea.id, fromStage: from, toStage: input.toStage,
        decision: input.decision, deciderId: DEMO_USER_ID, deciderRole: action?.role ?? "atasan",
        reason: input.reason ?? null,
        criteriaSnapshot: { result: null, configVersion: 0 },
        createdAt: new Date().toISOString(),
      };
      let escalation: T.Escalation | undefined;
      if (input.decision === "escalate") {
        escalation = {
          id: nextId("eskalasi"), ideaId: idea.id, question: input.reason ?? "Eskalasi (contoh demo)",
          requestedBy: DEMO_USER_ID, assigneeId: idea.atasanId, status: "terbuka",
          decision: null, decidedAt: null, createdAt: transition.createdAt,
        };
        idea.escalations.push(escalation);
      } else {
        idea.currentStage = input.toStage;
        if (input.decision === "no_go") {
          idea.status = "tidak_dilanjutkan";
          idea.rejectionNotice = {
            id: nextId("penolakan"), ideaId: idea.id,
            recipientName: idea.proposer.name, recipientContact: idea.proposer.contact,
            body: `Terima kasih, ide belum dilanjutkan. Alasan: ${input.reason ?? "-"}. Bisa diajukan ulang setelah: ${input.resubmitCondition ?? "-"}. (contoh demo)`,
            channel: "dicatat", createdAt: transition.createdAt,
          };
        }
        if (input.toStage === "selesai") {
          idea.status = "selesai";
          idea.progressPct = 100;
          idea.onHold = false;
        }
      }
      idea.transitions.push(transition);
      touch(idea);
      return ok({
        idea: detailOf(idea), transition: clone(transition),
        ...(idea.rejectionNotice && input.decision === "no_go" ? { rejectionNotice: clone(idea.rejectionNotice) } : {}),
        ...(escalation ? { escalation: clone(escalation) } : {}),
      });
    },
    async addInterview(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const interview: T.Interview = {
        id: nextId("wawancara"), heldOn: input.heldOn, notes: input.notes,
        interviewerId: input.interviewerId ?? DEMO_USER_ID, createdAt: new Date().toISOString(),
      };
      idea.interviews.push(interview);
      touch(idea);
      return ok({ interview: clone(interview) });
    },
    async saveScqa(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      idea.scqa = {
        situation: input.situation ?? idea.scqa?.situation ?? "",
        complication: input.complication ?? idea.scqa?.complication ?? "",
        question: input.question ?? idea.scqa?.question ?? "",
        answer: input.answer ?? idea.scqa?.answer ?? "",
        updatedAt: new Date().toISOString(), updatedBy: DEMO_USER_ID,
      };
      touch(idea);
      return ok({ scqa: clone(idea.scqa) });
    },
    async saveProgramDoc(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const prev = idea.programDoc;
      const empty = {
        problem: null, goal: null, targetMetrics: null, scopeIn: null, scopeOut: null, costEstimateRp: null,
        benefitEstimate: null, bigPlanFlow: null, bigPlanMilestones: null, bigPlanBudgetRp: null,
      };
      const given = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined));
      idea.programDoc = { ...empty, ...prev, ...given, updatedAt: new Date().toISOString(), updatedBy: DEMO_USER_ID };
      touch(idea);
      return ok({ programDoc: clone(idea.programDoc) });
    },
    async board(id) {
      const idea = find(id);
      if (!idea) return notFound();
      return ok({ sprints: clone(idea.sprints), backlog: clone(idea.backlog), tasks: clone(idea.tasks), risks: clone(idea.risks) });
    },
    async addSprint(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const sprint: T.Sprint = { id: nextId("sprint"), ...input };
      idea.sprints.push(sprint); touch(idea);
      return ok({ sprint: clone(sprint) });
    },
    async addBacklog(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const backlogItem: T.BacklogItem = {
        id: nextId("backlog"), title: input.title, description: input.description ?? null,
        sprintId: input.sprintId ?? null, position: input.position, status: input.status,
      };
      idea.backlog.push(backlogItem); touch(idea);
      return ok({ backlogItem: clone(backlogItem) });
    },
    async addTask(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const task: T.Task = {
        id: nextId("task"), title: input.title, backlogItemId: input.backlogItemId ?? null,
        picUserId: input.picUserId ?? null, dueOn: input.dueOn ?? null, status: input.status,
      };
      idea.tasks.push(task); touch(idea);
      return ok({ task: clone(task) });
    },
    async addRisk(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const risk: T.Risk = { id: nextId("risiko"), ...input };
      idea.risks.push(risk); touch(idea);
      return ok({ risk: clone(risk) });
    },
    async updateBacklog(id, itemId, input) {
      const idea = find(id);
      const item = idea?.backlog.find((b) => b.id === itemId);
      if (!idea || !item) return notFound();
      Object.assign(item, input); touch(idea);
      return ok({ backlogItem: clone(item) });
    },
    async updateTask(id, taskId, input) {
      const idea = find(id);
      const task = idea?.tasks.find((t) => t.id === taskId);
      if (!idea || !task) return notFound();
      Object.assign(task, input); touch(idea);
      return ok({ task: clone(task) });
    },
    updateSprint: async (id, childId, input) => edit(id, "sprints", childId, input, "sprint"),
    updateRisk: async (id, childId, input) => edit(id, "risks", childId, input, "risk"),
    updateWeeklyReport: async (id, childId, input) => edit(id, "weeklyReports", childId, input, "weeklyReport"),
    deleteSprint: async (id, childId) => {
      for (const item of find(id)?.backlog ?? []) if (item.sprintId === childId) item.sprintId = null;
      return drop(id, "sprints", childId);
    },
    deleteBacklog: async (id, childId) => {
      for (const task of find(id)?.tasks ?? []) if (task.backlogItemId === childId) task.backlogItemId = null;
      return drop(id, "backlog", childId);
    },
    deleteTask: async (id, childId) => drop(id, "tasks", childId),
    deleteRisk: async (id, childId) => drop(id, "risks", childId),
    deleteCostEntry: async (id, childId) => drop(id, "costEntries", childId),
    async addScopeChange(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const scopeChange: T.ScopeChange = { id: nextId("scope"), ...input, status: "diajukan", decisionNote: null };
      idea.scopeChanges.push(scopeChange); touch(idea);
      return ok({ scopeChange: clone(scopeChange) });
    },
    async scopeChanges(id) {
      const idea = find(id);
      return idea ? ok({ scopeChanges: clone(idea.scopeChanges) }) : notFound();
    },
    async decideScopeChange(id, changeId, input) {
      const idea = find(id);
      const change = idea?.scopeChanges.find((c) => c.id === changeId);
      if (!idea || !change) return notFound();
      change.status = input.approve ? "disetujui" : "ditolak";
      change.decisionNote = input.note ?? null;
      touch(idea);
      return ok({ scopeChange: clone(change) });
    },
    async monitoring(id) {
      const idea = find(id);
      if (!idea) return notFound();
      const detail = detailOf(idea);
      const plannedRp = idea.costEntries.filter((c) => c.kind === "rencana").reduce((a, c) => a + c.amountRp, 0);
      const actualRp = idea.costEntries.filter((c) => c.kind === "realisasi").reduce((a, c) => a + c.amountRp, 0);
      return ok({
        plannedRp, actualRp,
        costPct: plannedRp > 0 ? Math.round((actualRp / plannedRp) * 100) : null,
        lateDays: lateDaysOf(idea),
        rag: detail.ragView as T.RagView,
        costEntries: clone(idea.costEntries),
        weeklyReports: clone(idea.weeklyReports),
      });
    },
    async addWeeklyReport(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      if (idea.weeklyReports.some((w) => w.weekStart === input.weekStart)) return { status: "conflict" };
      const weeklyReport: T.WeeklyReport = {
        id: nextId("weekly"), weekStart: input.weekStart, done: input.done, next: input.next,
        blockers: input.blockers ?? "", demoable: input.demoable ?? "",
      };
      idea.weeklyReports.push(weeklyReport); touch(idea);
      return ok({ weeklyReport: clone(weeklyReport) });
    },
    async addCostEntry(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const costEntry: T.CostEntry = { id: nextId("biaya"), ...input, note: input.note ?? null };
      idea.costEntries.push(costEntry); touch(idea);
      return ok({ costEntry: clone(costEntry) });
    },
    async setRagOverride(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      idea.ragOverride = { color: input.color, reason: input.reason };
      touch(idea);
      return ok({ rag: detailOf(idea).ragView as T.RagView });
    },
    async escalations(id) {
      const idea = find(id);
      return idea ? ok({ escalations: clone(idea.escalations) }) : notFound();
    },
    async createEscalation(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      const escalation: T.Escalation = {
        id: nextId("eskalasi"), ideaId: idea.id, question: input.question,
        requestedBy: DEMO_USER_ID, assigneeId: idea.atasanId, status: "terbuka",
        decision: null, decidedAt: null, createdAt: new Date().toISOString(),
      };
      idea.escalations.push(escalation); touch(idea);
      return ok({ escalation: clone(escalation) });
    },
    async decideEscalation(id, escId, input) {
      const idea = find(id);
      const escalation = idea?.escalations.find((e) => e.id === escId);
      if (!idea || !escalation) return notFound();
      escalation.status = "diputus";
      escalation.decision = input.decision;
      escalation.decidedAt = new Date().toISOString();
      touch(idea);
      return ok({ escalation: clone(escalation) });
    },
    async closing(id) {
      const idea = find(id);
      return idea ? ok({ closing: clone(idea.closing) }) : notFound();
    },
    async saveClosing(id, input) {
      const idea = find(id);
      if (!idea) return notFound();
      idea.closing = { ...idea.closing, ...input, preparedBy: idea.closing.preparedBy ?? DEMO_USER_ID };
      touch(idea);
      return ok({ closing: clone(idea.closing) });
    },
    async signOff(id) {
      const idea = find(id);
      if (!idea) return notFound();
      if (!idea.closing.preparedBy) return { status: "conflict", detail: "Penutupan belum diisi. Minta PM mengisi dan menyimpannya dulu, baru ditandatangani." };
      idea.closing = { ...idea.closing, signedOffBy: DEMO_USER_ID, signedOffAt: new Date().toISOString() };
      touch(idea);
      return ok({ closing: clone(idea.closing) });
    },
    async listNotulen() {
      const items = (load().notulen ?? []).map(({ id, meetingOn, createdBy, createdAt }) => ({ id, meetingOn, createdBy, createdAt }));
      return ok({ ready: true, notulen: items.sort((a, b) => b.meetingOn.localeCompare(a.meetingOn)) });
    },
    async getNotulen(id) {
      const found = load().notulen?.find((n) => n.id === id);
      return found ? ok({ notulen: clone(found) }) : notFound();
    },
    async addNotulen(input) {
      const notulen: T.NotulenFull = { id: nextId("notulen"), ...input, createdBy: DEMO_USER_ID, createdAt: new Date().toISOString() };
      load().notulen = [notulen, ...(load().notulen ?? [])];
      save();
      return ok({ notulen: clone(notulen) });
    },
    async deleteNotulen(id) {
      const s = load();
      s.notulen = (s.notulen ?? []).filter((n) => n.id !== id);
      save();
      return ok({ deleted: id });
    },
    async listFollowUps() {
      return ok({ ready: true, followUps: clone((load().followUps ?? []).filter((f) => f.status !== "batal")) });
    },
    async addFollowUp(input) {
      const followUp: T.FollowUp = {
        id: nextId("tugas"), ...input, ideaId: input.ideaId ?? null, status: "terbuka", doneOn: null,
        createdBy: DEMO_USER_ID, createdAt: new Date().toISOString(),
      };
      load().followUps = [...(load().followUps ?? []), followUp];
      save();
      return ok({ followUp: clone(followUp) });
    },
    async updateFollowUp(id, input) {
      const found = load().followUps?.find((f) => f.id === id);
      if (!found) return notFound();
      Object.assign(found, input);
      found.doneOn = found.status === "selesai" ? (found.doneOn ?? todayWib()) : null;
      save();
      return ok({ followUp: clone(found) });
    },
    async myWork() {
      const ideas = load().ideas;
      return ok({
        tasks: clone(ideas.flatMap((i) => i.tasks.filter((t) => t.picUserId === DEMO_USER_ID && t.status !== "selesai").map((t) => ({ ...t, ideaId: i.id })))),
        scopeChanges: clone(ideas.flatMap((i) => i.scopeChanges.filter((c) => c.status === "diajukan").map((c) => ({ ...c, ideaId: i.id })))),
      });
    },
    async stopIdea(id, reason) {
      const idea = find(id);
      if (!idea) return notFound();
      if (idea.status !== "aktif") return { status: "conflict", currentStage: idea.currentStage };
      idea.transitions.push({
        id: nextId("transisi"), ideaId: id, fromStage: idea.currentStage, toStage: "tidak_dilanjutkan", decision: "no_go",
        deciderId: DEMO_USER_ID, deciderRole: "atasan", reason, criteriaSnapshot: { result: null, configVersion: 0 }, createdAt: new Date().toISOString(),
      });
      idea.currentStage = "tidak_dilanjutkan";
      idea.status = "tidak_dilanjutkan";
      touch(idea);
      return ok({ stopped: id });
    },
  };
}
