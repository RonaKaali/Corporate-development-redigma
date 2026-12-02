import { childCollection } from "@/lib/bdpm/child-routes";
import { parseRisk } from "@/lib/bdpm/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = childCollection({
  kind: "risks",
  key: "risk",
  parse: parseRisk,
});
