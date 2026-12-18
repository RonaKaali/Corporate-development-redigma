import { childCollection } from "@/lib/bdpm/child-routes";
import { parseWeeklyReport } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = childCollection({
  kind: "weeklyReports",
  key: "weeklyReport",
  parse: parseWeeklyReport,
  extra: (actor) => ({ authorId: actor.userId }),
});
