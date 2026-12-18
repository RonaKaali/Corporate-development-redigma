import { childItem } from "@/lib/bdpm/child-routes";
import { parseWeeklyReportPatch } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routes = childItem(
  {
    kind: "weeklyReports",
    key: "weeklyReport",
    parse: parseWeeklyReportPatch,
  },
  "reportId",
);

export const PATCH = routes.PATCH;
