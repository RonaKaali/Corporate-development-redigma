import { childItem } from "@/lib/bdpm/child-routes";
import { parseCostEntry } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routes = childItem(
  {
    kind: "costEntries",
    key: "costEntry",
    parse: parseCostEntry,
  },
  "entryId",
);

export const DELETE = routes.DELETE;
