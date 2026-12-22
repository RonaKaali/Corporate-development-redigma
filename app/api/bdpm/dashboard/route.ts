import { requireBdpmActor } from "@/lib/bdpm/actor";
import { ok, withErrors } from "@/lib/bdpm/http";
import { today } from "@/lib/bdpm/route-kit";
import { getConfig, latestWeeklyReports, listIdeas, listMonthlyCost, listOpenEscalations } from "@/lib/bdpm/repository";
import { STAGES } from "@/lib/bdpm/types";
import type { DashboardResponse, IdeaStatus, RagColor, Stage } from "@/lib/bdpm/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrors<Record<string, never>>(async () => {
  const { db } = await requireBdpmActor();
  const config = await getConfig(db);
  const [ideas, monthlyCost, weekly, openEscalations] = await Promise.all([
    listIdeas(db, { stage: null, status: null }, config.rag, today()),
    listMonthlyCost(db),
    latestWeeklyReports(db),
    listOpenEscalations(db),
  ]);
  const byStage = Object.fromEntries(STAGES.map((stage) => [stage, 0])) as Record<Stage, number>;
  const byStatus: Record<IdeaStatus, number> = { aktif: 0, tidak_dilanjutkan: 0, selesai: 0 };
  const byRag: Record<RagColor, number> = { hijau: 0, kuning: 0, merah: 0 };
  for (const idea of ideas) {
    byStage[idea.currentStage] += 1;
    byStatus[idea.status] += 1;
    if (idea.rag) byRag[idea.rag] += 1;
  }
  const payload: DashboardResponse = { byStage, byStatus, byRag, monthlyCost, ideas, weekly, openEscalations };
  return ok(payload);
});
