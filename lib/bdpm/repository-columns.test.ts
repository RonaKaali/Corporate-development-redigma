import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { snake } from "./db";
import { SELECTED_COLUMNS } from "./repository";

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(path.resolve(here, "../../supabase/migrations/20261202130000_bdpm_tracker.sql"), "utf8");

function tableColumns(table: string): string[] {
  const match = new RegExp(`create table if not exists bdpm\\.${table} \\(([\\s\\S]*?)\\n\\);`).exec(sql);
  if (!match?.[1]) return [];
  return match[1]
    .split("\n")
    .map((line) => line.trim().split(/\s+/)[0] ?? "")
    .filter((word) => /^[a-z_]+$/.test(word) && !["check", "unique", "primary", "constraint"].includes(word));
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
