import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { STAGE_EDGES } from "./stage-machine";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface StageEdgeRow {
  from: string;
  decision: string;
  to: string;
  role: string;
  gate: string | null;
  checksCriteria: boolean;
  needsReason: boolean;
}

const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/20261202130000_bdpm_tracker.sql"
);
const migrationContent = readFileSync(migrationPath, "utf8");

const startIndex = migrationContent.indexOf("insert into bdpm_private.stage_edges");
const endIndex = migrationContent.indexOf("on conflict", startIndex);
const insertBlock = migrationContent.slice(startIndex, endIndex);

const rowRegex = /\(\s*'([a-z_]+)',\s*'([a-z_]+)',\s*'([a-z_]+)',\s*'([a-z_]+)',\s*(null|'[a-z0-9_]+'),\s*(true|false),\s*(false|true)\s*\)/g;

const parsedRows: StageEdgeRow[] = [];
let match: RegExpExecArray | null;
while ((match = rowRegex.exec(insertBlock)) !== null) {
  const rawGate = match[5];
  const gate = rawGate === "null" ? null : rawGate.slice(1, -1);
  parsedRows.push({
    from: match[1],
    decision: match[2],
    to: match[3],
    role: match[4],
    gate,
    checksCriteria: match[6] === "true",
    needsReason: match[7] === "true",
  });
}

const sortKey = (edge: { from: string; decision: string; to: string }) =>
  `${edge.from}|${edge.decision}|${edge.to}`;

const sortedParsed = [...parsedRows].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
const sortedMachine = [...STAGE_EDGES].map((e) => ({
  from: e.from,
  decision: e.decision,
  to: e.to,
  role: e.role,
  gate: e.gate,
  checksCriteria: e.checksCriteria,
  needsReason: e.needsReason,
})).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

describe("stage-edges sql migration vs stage-machine", () => {
  it("parsed rows length equals STAGE_EDGES.length and is greater than zero", () => {
    expect(parsedRows.length).toBeGreaterThan(0);
    expect(parsedRows.length).toBe(STAGE_EDGES.length);
  });

  it("parsed rows deep-equal STAGE_EDGES mapped to plain objects, order-insensitive", () => {
    expect(sortedParsed).toEqual(sortedMachine);
  });
});
