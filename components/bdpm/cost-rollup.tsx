import type { MonthRollup } from "@/lib/bdpm/rollup";
import { monthLabel } from "@/lib/bdpm/rollup";
import { formatRp } from "@/lib/bdpm/messages";

export function CostRollupTable({ rows }: { rows: MonthRollup[] }) {
  if (rows.length === 0) {
    return <div className="text-sm text-muted-foreground">Belum ada biaya.</div>;
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <caption className="sr-only">Biaya per Bulan</caption>
          <thead>
            <tr className="border-b border-border">
              <th className="py-2 px-3 font-semibold">Bulan</th>
              <th className="py-2 px-3 font-semibold text-right">Rencana</th>
              <th className="py-2 px-3 font-semibold text-right">Realisasi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.month} className="border-b border-border last:border-0">
                <td className="py-2 px-3 whitespace-nowrap">{monthLabel(row.month)}</td>
                <td className="py-2 px-3 text-right whitespace-nowrap">{formatRp(row.plannedRp)}</td>
                <td className="py-2 px-3 text-right whitespace-nowrap">{formatRp(row.actualRp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Bulan dihitung dari tanggal biaya.</p>
    </div>
  );
}

export function DashboardCostRollup({ rows }: { rows: MonthRollup[] }) {
  return (
    <div className="ocard space-y-3">
      <h2 className="text-sm font-bold">Biaya per bulan</h2>
      <CostRollupTable rows={rows} />
    </div>
  );
}
