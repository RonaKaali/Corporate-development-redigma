import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { listMembers } from "@/lib/bdpm/repository";
import { filterValue } from "@/lib/bdpm/route-kit";
import type { Role } from "@/lib/bdpm/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES: readonly Role[] = ["bd", "pm", "atasan"];

// ?role=atasan lists atasan candidates for the intake atasanId select.
export const GET = withErrors<Record<string, never>>(async (request) => {
  const { db } = await requireBdpmActor();
  const role = filterValue(new URL(request.url).searchParams.get("role"), ROLES, "role");
  const members = await listMembers(db);
  return ok({ members: role ? members.filter((member) => member.roles.includes(role)) : members });
});
