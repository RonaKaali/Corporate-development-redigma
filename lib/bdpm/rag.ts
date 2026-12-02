import type { ConfigRag, RagColor, RagView, TaskStatus } from "./types";

export interface RagInput {
  tasks: { dueOn: string | null; status: TaskStatus }[];
  plannedRp: number;
  actualRp: number;
  openEscalations: number;
  override: { color: RagColor; reason: string | null } | null;
  today: string;
}

const DAY_MS = 86_400_000;
const WIB_OFFSET_MS = 7 * 3_600_000;

export function todayWib(now: Date): string {
  return new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export function computeRag(input: RagInput, config: ConfigRag): RagView {
  const lateDays = input.tasks.reduce((worst, task) => {
    if (task.status === "selesai" || task.dueOn === null) return worst;
    return Math.max(worst, daysBetween(task.dueOn, input.today));
  }, 0);
  const costPct = input.plannedRp > 0 ? Math.round((input.actualRp / input.plannedRp) * 1000) / 10 : null;
  const escalationRed = config.openEscalationIsRed && input.openEscalations > 0;
  const lateColor: RagColor =
    lateDays > config.kuning.maxLateDays ? "merah" : lateDays > config.hijau.maxLateDays ? "kuning" : "hijau";
  const costColor: RagColor =
    costPct === null
      ? "hijau"
      : costPct > config.kuning.maxCostPct
        ? "merah"
        : costPct > config.hijau.maxCostPct
          ? "kuning"
          : "hijau";
  const reasons: string[] = [];
  if (lateColor !== "hijau") reasons.push(`terlambat ${lateDays} hari`);
  if (costColor !== "hijau") reasons.push(`biaya ${costPct}% dari rencana`);
  if (escalationRed) reasons.push(`ada ${input.openEscalations} eskalasi terbuka`);
  const colors: RagColor[] = [lateColor, costColor, escalationRed ? "merah" : "hijau"];
  const computed: RagColor = colors.includes("merah") ? "merah" : colors.includes("kuning") ? "kuning" : "hijau";
  return {
    computed,
    override: input.override?.color ?? null,
    overrideReason: input.override?.reason ?? null,
    effective: input.override?.color ?? computed,
    lateDays,
    costPct,
    reasons,
  };
}
