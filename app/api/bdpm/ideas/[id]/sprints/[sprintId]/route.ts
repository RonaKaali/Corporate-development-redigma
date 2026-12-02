import { childItem } from "@/lib/bdpm/child-routes";
import { parseSprintPatch } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routes = childItem(
  {
    kind: "sprints",
    key: "sprint",
    parse: parseSprintPatch,
  },
  "sprintId",
);

export const PATCH = routes.PATCH;
export const DELETE = routes.DELETE;
