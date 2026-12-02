import { childItem } from "@/lib/bdpm/child-routes";
import { parseTaskPatch } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routes = childItem(
  {
    kind: "tasks",
    key: "task",
    parse: parseTaskPatch,
    refs: [["backlogItemId", "backlog"]] as const,
  },
  "taskId",
);

export const PATCH = routes.PATCH;
export const DELETE = routes.DELETE;
