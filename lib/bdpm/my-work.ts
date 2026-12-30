import { isStale, splitPicNames, stepIndexOf } from "./ops";
import { memberAliases, memberShortName } from "./people";
import { daysBetween, lastUpdateOn, normalizeWorkplan, pendingStop, relativeDays } from "./workplan";
import { formatTanggalId } from "./tracker";
import type { Actor, Escalation, FollowUp, IdeaSummary, Member, MyWorkResponse } from "./types";

/**
 * Tugasku: semua yang ditunggu dari satu orang (keputusan, tugas, update, proyek),
 * dan teks pengingat hari Rabu untuk grup tim. Semua fungsi murni.
 */

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Update proyek ditunggu dari PIC-nya; kalau PIC kosong, dari PM. */
export function isResponsible(idea: IdeaSummary, member: Member): boolean {
  const names = splitPicNames(idea.picName);
  if (names.length === 0) return idea.pmId === member.userId;
  const aliases = memberAliases(member);
  return names.some((n) => aliases.includes(norm(n)));
}

export interface DecisionItem {
  key: string;
  idea: IdeaSummary;
  text: string;
  /** "stop" dijawab langsung di Tugasku; lainnya dibuka di halaman proyek. */
  kind: "stop" | "open";
  href: string;
}

export interface TodoItem {
  key: string;
  title: string;
  dueOn: string | null;
  idea: IdeaSummary | null;
  /** null = tugas eksekusi proyek (dibuka di proyeknya). */
  followUp: FollowUp | null;
}

export interface MyWork {
  decisions: DecisionItem[];
  todos: TodoItem[];
  updates: { idea: IdeaSummary; text: string }[];
  projects: IdeaSummary[];
}

export function buildMyWork(input: {
  actor: Actor;
  ideas: readonly IdeaSummary[];
  escalations: readonly Escalation[];
  followUps: readonly FollowUp[];
  work: MyWorkResponse;
  today: string;
}): MyWork {
  const { actor, ideas, escalations, followUps, work, today } = input;
  const byId = new Map(ideas.map((i) => [i.id, i]));
  const active = ideas.filter((i) => i.status === "aktif");
  const isAtasan = actor.roles.includes("atasan");
  const page = (idea: IdeaSummary, query = "") => `/bdpm/proyek/${encodeURIComponent(idea.id)}${query}`;

  const decisions: DecisionItem[] = [];
  if (isAtasan) {
    for (const idea of active) {
      const stop = pendingStop(normalizeWorkplan(idea.workplan).decisions);
      if (stop) decisions.push({ key: `stop-${idea.id}`, idea, kind: "stop", text: stop.note, href: page(idea) });
    }
    for (const e of escalations) {
      const idea = byId.get(e.ideaId);
      if (idea?.status === "aktif" && e.assigneeId === actor.userId) decisions.push({ key: e.id, idea, kind: "open", text: `Eskalasi: ${e.question}`, href: page(idea, "?tab=pm") });
    }
    for (const c of work.scopeChanges) {
      const idea = byId.get(c.ideaId);
      if (idea?.status === "aktif" && idea.atasanId === actor.userId) decisions.push({ key: c.id, idea, kind: "open", text: `Usulan perubahan: ${c.proposal}`, href: page(idea, "?tab=pm") });
    }
    for (const idea of active) {
      if (idea.atasanId !== actor.userId || idea.onHold) continue;
      if (idea.currentStage === "keputusan") decisions.push({ key: `gate-${idea.id}`, idea, kind: "open", text: "Ide menunggu diputuskan lanjut atau tidak", href: page(idea) });
      if (idea.currentStage === "penutupan") decisions.push({ key: `gate-${idea.id}`, idea, kind: "open", text: "Penutupan menunggu diperiksa dan ditandatangani", href: page(idea, "?tab=pm") });
    }
  }

  const live = (ideaId: string | null) => ideaId === null || byId.get(ideaId)?.status === "aktif";
  const todos: TodoItem[] = [
    ...openFollowUps(followUps, ideas)
      .filter((f) => f.ownerId === actor.userId)
      .map((f) => ({ key: f.id, title: f.title, dueOn: f.dueOn, idea: f.ideaId ? (byId.get(f.ideaId) ?? null) : null, followUp: f })),
    ...work.tasks.filter((t) => live(t.ideaId)).map((t) => ({ key: t.id, title: t.title, dueOn: t.dueOn, idea: byId.get(t.ideaId) ?? null, followUp: null })),
  ].sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || a.title.localeCompare(b.title, "id"));

  const mine = active.filter((i) => isResponsible(i, actor));
  return {
    decisions,
    todos,
    updates: mine
      .filter((i) => isStale(i, today))
      .map((idea) => {
        const last = lastUpdateOn(normalizeWorkplan(idea.workplan), today);
        return { idea, text: last ? `Update terakhir ${relativeDays(last, today)}` : "Belum pernah di-update" };
      }),
    projects: active.filter((i) => mine.includes(i) || i.pmId === actor.userId || (stepIndexOf(i.currentStage) < 2 && i.bdId === actor.userId)),
  };
}

/** Tugas rapat yang masih terbuka dan proyeknya (bila ada) masih aktif, tenggat terdekat di atas. */
export function openFollowUps(followUps: readonly FollowUp[], ideas: readonly IdeaSummary[]): FollowUp[] {
  const active = new Set(ideas.filter((i) => i.status === "aktif").map((i) => i.id));
  return followUps
    .filter((f) => f.status === "terbuka" && (f.ideaId === null || active.has(f.ideaId)))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.createdAt.localeCompare(b.createdAt));
}

export const ownerName = (id: string, members: readonly Member[]): string => {
  const m = members.find((x) => x.userId === id);
  return m ? memberShortName(m) : "-";
};

/** "lewat 3 hari" / "hari ini" / "besok" / tanggal. */
export function dueText(dueOn: string, today: string): string {
  const left = daysBetween(today, dueOn);
  if (left < 0) return `lewat ${-left} hari`;
  if (left === 0) return "hari ini";
  if (left === 1) return "besok";
  return formatTanggalId(dueOn);
}

/** Pesan pengingat untuk grup tim sebelum rapat Kamis. */
export function reminderText(input: {
  ideas: readonly IdeaSummary[];
  escalations: readonly Escalation[];
  followUps: readonly FollowUp[];
  members: readonly Member[];
  meetingOn: string;
  today: string;
  link: string;
}): string {
  const { ideas, escalations, followUps, members, meetingOn, today, link } = input;
  const active = ideas.filter((i) => i.status === "aktif");
  const lines = [`*Pengingat weekly Kamis, ${formatTanggalId(meetingOn)} jam 12.00 WIB*`];
  const section = (title: string, rows: string[]) => {
    if (rows.length) lines.push("", `*${title}*`, ...rows.map((r) => `• ${r}`));
  };

  const stale = new Map<string, string[]>();
  for (const idea of active.filter((i) => isStale(i, today))) {
    const people = members.filter((m) => isResponsible(idea, m)).map(memberShortName);
    const names = people.length ? people : splitPicNames(idea.picName);
    for (const name of names.length ? names : ["Belum ada PIC"]) stale.set(name, [...(stale.get(name) ?? []), idea.title]);
  }
  section("Belum update, tolong diisi sebelum rapat", [...stale].map(([name, titles]) => `${name}: ${titles.join(", ")}`));

  const title = (id: string | null) => ideas.find((i) => i.id === id)?.title;
  section(
    "Tugas yang ditagih di rapat",
    openFollowUps(followUps, ideas)
      .filter((f) => f.dueOn <= meetingOn)
      .map((f) => `${ownerName(f.ownerId, members)}: ${f.title}${title(f.ideaId) ? ` (${title(f.ideaId)})` : ""}, tenggat ${dueText(f.dueOn, today)}`),
  );

  section("Yang perlu diputuskan", [
    ...active.flatMap((i) => {
      const stop = pendingStop(normalizeWorkplan(i.workplan).decisions);
      return stop ? [`${i.title}: usul stop${stop.note ? `, ${stop.note}` : ""}`] : [];
    }),
    ...escalations.filter((e) => active.some((i) => i.id === e.ideaId)).map((e) => `${title(e.ideaId)}: ${e.question}`),
    ...active.filter((i) => i.currentStage === "keputusan" && !i.onHold).map((i) => `${i.title}: ide lanjut atau tidak`),
  ]);

  if (lines.length === 1) lines.push("", "Semua proyek sudah di-update dan tidak ada tugas yang jatuh tempo.");
  lines.push("", `Isi di sini: ${link}`);
  return lines.join("\n");
}
