import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { snake } from "./db";
import { SELECTED_COLUMNS } from "./repository";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "../../supabase/migrations");
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(path.join(dir, f), "utf8"))
  .join("\n");

function tableColumns(table: string): string[] {
  const match = new RegExp(`create table if not exists bdpm\\.${table} \\(([\\s\\S]*?)\\n\\);`).exec(sql);
  if (!match?.[1]) return [];
  const added = [...sql.matchAll(new RegExp(`alter table bdpm\\.${table} add column if not exists ([a-z_]+)`, "g"))].map((m) => m[1]);
  return [...added, ...match[1]
    .split("\n")
    .map((line) => line.trim().split(/\s+/)[0] ?? "")
    .filter((word) => /^[a-z_]+$/.test(word) && !["check", "unique", "primary", "constraint"].includes(word))];
}

describe("repository columns exist in the bdpm migration", () => {
  for (const [table, keys] of Object.entries(SELECTED_COLUMNS)) {
    it(table, () => {
      const known = tableColumns(table);
      expect(known.length).toBeGreaterThan(0);
      expect(keys.map(snake).filter((column) => !known.includes(column))).toEqual([]);
    });
  }
});
