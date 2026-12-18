import { childCollection } from "@/lib/bdpm/child-routes";
import { parseBacklog } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = childCollection({
  kind: "backlog",
  key: "backlogItem",
  parse: parseBacklog,
  refs: [["sprintId", "sprints"]] as const,
});
