import { childItem } from "@/lib/bdpm/child-routes";
import { parseBacklogPatch } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routes = childItem(
  {
    kind: "backlog",
    key: "backlogItem",
    parse: parseBacklogPatch,
    refs: [["sprintId", "sprints"]] as const,
  },
  "itemId",
);

export const PATCH = routes.PATCH;
export const DELETE = routes.DELETE;
