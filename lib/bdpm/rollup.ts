import type * as T from "./types";

export type MonthRollup = T.MonthlyCost;

export function rollupByMonth(entries: T.CostEntry[]): MonthRollup[] {
  const map = new Map<string, { plannedRp: number; actualRp: number }>();

  for (const entry of entries) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.period)) {
      continue;
    }
    const month = entry.period.slice(0, 7);
    let current = map.get(month);
    if (!current) {
      current = { plannedRp: 0, actualRp: 0 };
      map.set(month, current);
    }
    if (entry.kind === "rencana") {
      current.plannedRp += entry.amountRp;
    } else if (entry.kind === "realisasi") {
      current.actualRp += entry.amountRp;
    }
  }

  const result: MonthRollup[] = [];
  for (const [month, vals] of map.entries()) {
    result.push({ month, ...vals });
  }

  result.sort((a, b) => a.month.localeCompare(b.month));
  return result;
}

export function monthLabel(month: string): string {
  const parts = month.split("-");
  if (parts.length !== 2) return month;
  const yearStr = parts[0];
  const monthStr = parts[1];
  if (!yearStr || !monthStr) return month;
  const monthNum = parseInt(monthStr, 10);
  if (isNaN(monthNum) || monthNum < 1 || monthNum > 12) return month;

  const names = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const name = names[monthNum - 1];
  if (!name) return month;
  return `${name} ${yearStr}`;
}
