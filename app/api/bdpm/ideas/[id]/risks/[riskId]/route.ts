import { childItem } from "@/lib/bdpm/child-routes";
import { parseRiskPatch } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routes = childItem(
  {
    kind: "risks",
    key: "risk",
    parse: parseRiskPatch,
  },
  "riskId",
);

export const PATCH = routes.PATCH;
export const DELETE = routes.DELETE;
