import { isStale, splitPicNames } from "./ops";
import { progressValue } from "./tracker";
import { normalizeWorkplan } from "./workplan";
import type { IdeaSummary, Member, Role, WeeklyDecisionKind } from "./types";

/**
 * Data per orang (halaman Tim). Orang dikenali dari nama PIC di proyek ("Hilal", "Mojo")
 * dan dicocokkan ke akun anggota lewat nama tampilan: kata pertama, kata pertama di dalam
 * kurung, atau nama lengkap — "Hilal (Rona Fatahilah)" cocok dengan "Hilal" dan "Rona".
 */

const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Semua sebutan yang menunjuk ke akun ini (huruf kecil). */
export function memberAliases(member: Member): string[] {
  const out = new Set<string>();
  const display = member.displayName.trim();
  if (display) out.add(norm(display));
  const outside = display.replace(/\([^)]*\)/g, " ").trim();
  if (outside) {
    out.add(norm(outside));
    out.add(norm(outside.split(/\s+/)[0]));
  }
  for (const inside of display.matchAll(/\(([^)]+)\)/g)) {
    const text = inside[1].trim();
    if (text) {
      out.add(norm(text));
      out.add(norm(text.split(/\s+/)[0]));
    }
  }
  const local = member.email.split("@")[0];
  if (local) out.add(norm(local));
  return [...out].filter(Boolean);
}

/** Nama pendek untuk ditampilkan & dipakai di alamat: kata pertama nama tampilan. */
export function memberShortName(member: Member): string {
  const outside = member.displayName.replace(/\([^)]*\)/g, " ").trim();
  return (outside.split(/\s+/)[0] || member.displayName || member.email).trim();
}

export function findMember(name: string, members: readonly Member[]): Member | null {
  const key = norm(name);
  if (!key) return null;
  return members.find((m) => memberAliases(m).includes(key)) ?? null;
}

export const personHref = (name: string): string => `/bdpm/tim/${encodeURIComponent(name)}`;

export interface PersonStats {
  running: number;
  hold: number;
  done: number;
  stopped: number;
  stale: number;
  avgProgress: number | null;
}

export interface PersonSummary {
  name: string;
  member: Member | null;
  stats: PersonStats;
}

export type HistoryKind = "update" | "langkah" | "keputusan";

export interface HistoryEvent {
  on: string;
  ideaId: string;
  ideaTitle: string;
  kind: HistoryKind;
  text: string;
  decision?: WeeklyDecisionKind;
}

export interface AccountRoleIdea {
  idea: IdeaSummary;
  roles: Role[];
}

export interface PersonProfile extends PersonSummary {
  aliases: string[];
  picIdeas: IdeaSummary[];
  /** Proyek tempat akun ini tercatat sebagai BD / PM / atasan di sistem, tapi bukan PIC. */
  accountIdeas: AccountRoleIdea[];
  history: HistoryEvent[];
}

function aliasSet(name: string, member: Member | null): Set<string> {
  const set = new Set<string>([norm(name)]);
  if (member) for (const a of memberAliases(member)) set.add(a);
  return set;
}

function isPicOf(idea: IdeaSummary, aliases: Set<string>): boolean {
  return splitPicNames(idea.picName).some((n) => aliases.has(norm(n)));
}

function statsOf(ideas: readonly IdeaSummary[], today: string): PersonStats {
  const active = ideas.filter((i) => i.status === "aktif");
  const progress = active.filter((i) => !i.onHold).map(progressValue).filter((v): v is number => v != null);
  return {
    running: active.filter((i) => !i.onHold).length,
    hold: active.filter((i) => i.onHold).length,
    done: ideas.filter((i) => i.status === "selesai").length,
    stopped: ideas.filter((i) => i.status === "tidak_dilanjutkan").length,
    stale: active.filter((i) => isStale(i, today)).length,
    avgProgress: progress.length ? Math.round(progress.reduce((a, b) => a + b, 0) / progress.length) : null,
  };
}

/** Daftar semua orang: anggota (akun) + nama PIC yang belum punya akun. */
export function teamList(ideas: readonly IdeaSummary[], members: readonly Member[], today: string): PersonSummary[] {
  const people = new Map<string, { name: string; member: Member | null }>();
  for (const m of members) people.set(`m:${m.userId}`, { name: memberShortName(m), member: m });
  for (const idea of ideas) {
    for (const pic of splitPicNames(idea.picName)) {
      const m = findMember(pic, members);
      const key = m ? `m:${m.userId}` : `n:${norm(pic)}`;
      if (!people.has(key)) people.set(key, { name: pic, member: null });
    }
  }
  return [...people.values()]
    .map(({ name, member }) => {
      const aliases = aliasSet(name, member);
      return { name, member, stats: statsOf(ideas.filter((i) => isPicOf(i, aliases)), today) };
    })
    .sort(
      (a, b) =>
        b.stats.running + b.stats.hold - (a.stats.running + a.stats.hold) ||
        b.stats.done - a.stats.done ||
        a.name.localeCompare(b.name, "id"),
    );
}

/** Profil satu orang: proyek, peran di sistem, dan riwayat kegiatan (terbaru di atas). */
export function personProfile(name: string, ideas: readonly IdeaSummary[], members: readonly Member[], today: string): PersonProfile {
  const member = findMember(name, members);
  const aliases = aliasSet(name, member);
  const picIdeas = ideas.filter((i) => isPicOf(i, aliases));
  const picIds = new Set(picIdeas.map((i) => i.id));

  const accountIdeas: AccountRoleIdea[] = [];
  if (member) {
    for (const idea of ideas) {
      if (picIds.has(idea.id)) continue;
      const roles: Role[] = [];
      if (idea.bdId === member.userId) roles.push("bd");
      if (idea.pmId === member.userId) roles.push("pm");
      if (idea.atasanId === member.userId) roles.push("atasan");
      if (roles.length) accountIdeas.push({ idea, roles });
    }
  }

  const history: HistoryEvent[] = [];
  for (const idea of ideas) {
    const wp = normalizeWorkplan(idea.workplan);
    const mine = picIds.has(idea.id);
    for (const u of wp.updates) {
      if (aliases.has(norm(u.by)) || (mine && !u.by.trim())) {
        history.push({ on: u.on, ideaId: idea.id, ideaTitle: idea.title, kind: "update", text: u.note });
      }
    }
    if (mine) {
      for (const step of wp.steps) {
        if (step.done && step.doneOn) {
          history.push({ on: step.doneOn, ideaId: idea.id, ideaTitle: idea.title, kind: "langkah", text: `Langkah selesai: ${step.title}` });
        }
      }
    }
    for (const d of wp.decisions) {
      if (aliases.has(norm(d.by)) || mine) {
        history.push({ on: d.on, ideaId: idea.id, ideaTitle: idea.title, kind: "keputusan", text: d.note, decision: d.decision });
      }
    }
  }
  history.sort((a, b) => b.on.localeCompare(a.on) || a.ideaTitle.localeCompare(b.ideaTitle, "id"));

  return {
    name: member ? memberShortName(member) : name,
    member,
    aliases: [...aliases],
    stats: statsOf(picIdeas, today),
    picIdeas,
    accountIdeas,
    history,
  };
}
