"use client";

/**
 * Prototype data store: the whole Db lives in localStorage (this browser only, no network).
 * Demo states for review: add ?demo=memuat (loading), ?demo=galat (error) or ?demo=kosong (no projects) to any URL.
 */
import { useSyncExternalStore } from "react";
import { PREVIOUS_STORAGE_KEY, STORAGE_KEY } from "./config";
import { emptyDb, makeSeed } from "./seed";
import type { Actor, Db, Result, Role } from "./types";

export type StoreState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; db: Db; demo: boolean };
export type ProtoRole = "semua" | Role;

const ROLE_KEY = `${STORAGE_KEY}-role`;
const LOADING: StoreState = { status: "loading" };
const listeners = new Set<() => void>();
let real: StoreState | null = null;
let emptyDemo: StoreState | null = null;
let role: ProtoRole | null = null;
const ERROR_DEMO: StoreState = { status: "error", message: "Data contoh tidak bisa dibaca (mode demo galat)." };

export const PROTO_ROLES: { value: ProtoRole; label: string }[] = [
  { value: "semua", label: "Semua peran" },
  { value: "bd", label: "BD (Dina)" },
  { value: "pm", label: "PM (Raka)" },
  { value: "atasan", label: "Atasan (Wulan)" },
  { value: "anggota", label: "Anggota (Tono)" },
];

function demo(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("demo") ?? "";
}

function isDb(x: unknown): x is Db {
  const d = x as Db;
  return !!d && d.version === 1 && Array.isArray(d.members) && Array.isArray(d.projects);
}

function loadReal(): StoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const db = emptyDb();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      // r5 leftover is never read; drop it on first r6 init so it cannot confuse later checks.
      window.localStorage.removeItem(PREVIOUS_STORAGE_KEY);
      return { status: "ready", db, demo: false };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isDb(parsed)) return { status: "error", message: "Format data contoh di browser ini tidak dikenal." };
    return { status: "ready", db: parsed, demo: false };
  } catch {
    return { status: "error", message: "Data contoh di browser ini rusak atau tidak bisa dibaca." };
  }
}

function snapshot(): StoreState {
  const d = demo();
  if (d === "memuat") return LOADING;
  if (d === "galat") return ERROR_DEMO;
  real ??= loadReal();
  if (d === "kosong") {
    if (!emptyDemo && real.status === "ready") emptyDemo = { status: "ready", db: { ...real.db, projects: [] }, demo: true };
    return emptyDemo ?? real;
  }
  return real;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) real = null;
    if (e.key === ROLE_KEY) role = null;
    fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

function emit() {
  for (const fn of listeners) fn();
}

export function useStore(): StoreState {
  return useSyncExternalStore(subscribe, snapshot, () => LOADING);
}

/** Runs a domain mutation against the current Db. Saves and re-renders on success. Demo states never persist. */
export function mutate<T extends Db | { db: Db }>(fn: (db: Db, actor: Actor, now: Date) => Result<T>): Result<T> {
  const s = snapshot();
  if (s.status !== "ready") return { ok: false, error: "Data belum siap. Muat ulang halaman." };
  const res = fn(s.db, actorFor(currentRole()), new Date());
  if (!res.ok) return res;
  const v = res.value as Db | { db: Db };
  const db: Db = "version" in v ? v : v.db;
  if (s.demo) emptyDemo = { status: "ready", db, demo: true };
  else {
    real = { status: "ready", db, demo: false };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      return { ok: false, error: "Penyimpanan browser penuh. Kosongkan data lalu coba lagi." };
    }
  }
  emit();
  return res;
}

/** Persist db, refresh subscribers. Used by Isi data contoh / Kosongkan data. */
function persist(db: Db) {
  real = { status: "ready", db, demo: false };
  emptyDemo = null;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  emit();
}

/** Load the 15 sample projects, replacing whatever is stored. */
export function loadSampleData(now = new Date()) {
  persist(makeSeed(now));
}

/** Reset to an empty prototype (members only, 0 projects). */
export function clearData() {
  persist(emptyDb());
}

/** @deprecated use clearData */
export function resetData() {
  clearData();
}

function currentRole(): ProtoRole {
  if (role) return role;
  if (typeof window === "undefined") return "semua";
  const v = window.localStorage.getItem(ROLE_KEY);
  role = PROTO_ROLES.some((r) => r.value === v) ? (v as ProtoRole) : "semua";
  return role;
}

export function setRole(next: ProtoRole) {
  role = next;
  window.localStorage.setItem(ROLE_KEY, next);
  emit();
}

export function useRole(): ProtoRole {
  return useSyncExternalStore(subscribe, currentRole, () => "semua");
}

const ALL: Role[] = ["bd", "pm", "atasan", "anggota"];
const ROLE_MEMBER: Record<Role, string> = { bd: "m-bd1", pm: "m-pm1", atasan: "m-at1", anggota: "m-an1" };

export function actorFor(r: ProtoRole): Actor {
  return r === "semua" ? { memberId: "m-pm1", roles: ALL } : { memberId: ROLE_MEMBER[r], roles: [r] };
}

export function useActor(): Actor {
  return actorFor(useRole());
}
