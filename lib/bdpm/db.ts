import "server-only";
import { createServerClient } from "@/lib/supabase/server";
import { BdpmDbError, notFound } from "./http";
import type { DbErrorShape } from "./http";

export interface DbResult {
  data: unknown;
  error: DbErrorShape | null;
}

export interface Query extends PromiseLike<DbResult> {
  select(columns?: string): Query;
  eq(column: string, value: unknown): Query;
  neq(column: string, value: unknown): Query;
  in(column: string, values: readonly unknown[]): Query;
  ilike(column: string, pattern: string): Query;
  order(column: string, options: { ascending: boolean }): Query;
  limit(count: number): Query;
  maybeSingle(): Query;
}

export interface Table {
  select(columns: string): Query;
  insert(row: object): Query;
  update(row: object): Query;
  upsert(row: object, options: { onConflict: string }): Query;
  delete(): Query;
}

export interface BdpmDb {
  from(table: string): Table;
  rpc(fn: string, args: object): Query;
}

export type Row = Record<string, unknown>;

export async function bdpmDb(): Promise<BdpmDb> {
  const client = await createServerClient();
  return (client as unknown as { schema: (name: string) => BdpmDb }).schema("bdpm");
}

async function settle(query: PromiseLike<DbResult>): Promise<unknown> {
  let result: DbResult;
  try {
    result = await query;
  } catch (error) {
    throw new BdpmDbError({ message: error instanceof Error ? error.message : "fetch failed" });
  }
  if (result.error) throw new BdpmDbError(result.error);
  return result.data;
}

export async function rows(query: PromiseLike<DbResult>): Promise<Row[]> {
  const data = await settle(query);
  return Array.isArray(data) ? (data as Row[]) : [];
}

export async function maybeRow(query: PromiseLike<DbResult>): Promise<Row | null> {
  const data = await settle(query);
  return data && typeof data === "object" && !Array.isArray(data) ? (data as Row) : null;
}

export async function oneRow(query: PromiseLike<DbResult>): Promise<Row> {
  const found = await maybeRow(query);
  if (!found) throw notFound();
  return found;
}

export async function rpcData(query: PromiseLike<DbResult>): Promise<unknown> {
  return settle(query);
}

export const snake = (key: string): string => key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);

export const columns = (keys: readonly string[]): string => keys.map(snake).join(",");

export function pick<T>(row: Row, keys: readonly string[]): T {
  const out: Row = {};
  for (const key of keys) out[key] = row[snake(key)] ?? null;
  return out as T;
}

export function toDbRow(input: object): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) out[snake(key)] = value;
  }
  return out;
}
