import { childCollection } from "@/lib/bdpm/child-routes";
import { parseCostEntry } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = childCollection({
  kind: "costEntries",
  key: "costEntry",
  parse: parseCostEntry,
});
