import { childCollection } from "@/lib/bdpm/child-routes";
import { parseSprint } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = childCollection({
  kind: "sprints",
  key: "sprint",
  parse: parseSprint,
});
