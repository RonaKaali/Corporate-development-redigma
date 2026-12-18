import { childCollection } from "@/lib/bdpm/child-routes";
import { parseTask } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = childCollection({
  kind: "tasks",
  key: "task",
  parse: parseTask,
  refs: [["backlogItemId", "backlog"]] as const,
});
