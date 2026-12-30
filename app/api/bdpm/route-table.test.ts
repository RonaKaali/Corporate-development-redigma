import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

const CONTRACT: [string, string][] = [
  ["GET", "/me"],
  ["GET", "/members"],
  ["GET", "/config"],
  ["GET", "/dashboard"],
  ["POST", "/transcribe"],
  ["GET", "/proposers"],
  ["GET", "/notulen"],
  ["POST", "/notulen"],
  ["GET", "/notulen/[id]"],
  ["DELETE", "/notulen/[id]"],
  ["GET", "/follow-ups"],
  ["POST", "/follow-ups"],
  ["PATCH", "/follow-ups/[id]"],
  ["GET", "/my-work"],
  ["POST", "/ideas/[id]/stop"],
  ["GET", "/ideas"],
  ["POST", "/ideas"],
  ["GET", "/ideas/[id]"],
  ["PATCH", "/ideas/[id]"],
  ["DELETE", "/ideas/[id]"],
  ["GET", "/ideas/[id]/transitions"],
  ["POST", "/ideas/[id]/transitions"],
  ["POST", "/ideas/[id]/interviews"],
  ["PATCH", "/ideas/[id]/interviews/[interviewId]"],
  ["PUT", "/ideas/[id]/scqa"],
  ["PUT", "/ideas/[id]/program-doc"],
  ["POST", "/ideas/[id]/sprints"],
  ["PATCH", "/ideas/[id]/sprints/[sprintId]"],
  ["DELETE", "/ideas/[id]/sprints/[sprintId]"],
  ["POST", "/ideas/[id]/backlog"],
  ["PATCH", "/ideas/[id]/backlog/[itemId]"],
  ["DELETE", "/ideas/[id]/backlog/[itemId]"],
  ["POST", "/ideas/[id]/tasks"],
  ["PATCH", "/ideas/[id]/tasks/[taskId]"],
  ["DELETE", "/ideas/[id]/tasks/[taskId]"],
  ["POST", "/ideas/[id]/risks"],
  ["PATCH", "/ideas/[id]/risks/[riskId]"],
  ["DELETE", "/ideas/[id]/risks/[riskId]"],
  ["GET", "/ideas/[id]/board"],
  ["POST", "/ideas/[id]/weekly-reports"],
  ["PATCH", "/ideas/[id]/weekly-reports/[reportId]"],
  ["POST", "/ideas/[id]/cost-entries"],
  ["DELETE", "/ideas/[id]/cost-entries/[entryId]"],
  ["GET", "/ideas/[id]/monitoring"],
  ["PUT", "/ideas/[id]/rag-override"],
  ["GET", "/ideas/[id]/scope-changes"],
  ["POST", "/ideas/[id]/scope-changes"],
  ["POST", "/ideas/[id]/scope-changes/[changeId]/decision"],
  ["GET", "/ideas/[id]/escalations"],
  ["POST", "/ideas/[id]/escalations"],
  ["POST", "/ideas/[id]/escalations/[escId]/decision"],
  ["GET", "/ideas/[id]/closing"],
  ["PUT", "/ideas/[id]/closing"],
  ["POST", "/ideas/[id]/closing/sign-off"],
  ["GET", "/ideas/[id]/rejection-notice"],
];

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

function exported(file: string): string[] {
  return [...readFileSync(file, "utf8").matchAll(/^export const (GET|POST|PUT|PATCH|DELETE)\b/gm)].map((match) => match[1] ?? "");
}

describe("bdpm route table matches the contract", () => {
  const actual = routeFiles(ROOT)
    .flatMap((file) => {
      const route = `/${path.relative(ROOT, path.dirname(file)).split(path.sep).join("/")}`;
      return exported(file).map((method) => `${method} ${route}`);
    })
    .sort();

  it("exposes exactly the contract routes", () => {
    expect(actual).toEqual(CONTRACT.map(([method, route]) => `${method} ${route}`).sort());
  });

  it("every route file is nodejs and force-dynamic", () => {
    for (const file of routeFiles(ROOT)) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain('export const runtime = "nodejs";');
      expect(source).toContain('export const dynamic = "force-dynamic";');
    }
  });
});
