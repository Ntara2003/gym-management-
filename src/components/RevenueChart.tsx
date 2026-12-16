"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatZar } from "@/lib/money";

export interface MonthlyRevenuePoint {
  monthLabel: string;
  revenueCents: number;
}

export function RevenueChart({ data }: { data: MonthlyRevenuePoint[] }) {
  const chartData = data.map((d) => ({
    month: d.monthLabel,
    rands: Math.round(d.revenueCents / 100),
    cents: d.revenueCents,
  }));

  return (
    <div className="panel-card rounded-xl p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase text-white">
            Revenue — Last 6 Months
          </h2>
          <p className="text-xs text-zinc-400">Recorded payments in ZAR (Africa/Johannesburg)</p>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
            <XAxis dataKey="month" stroke="#a1a1aa" fontSize={12} />
            <YAxis
              stroke="#a1a1aa"
              fontSize={12}
              tickFormatter={(val: number) => `R${val.toLocaleString("en-ZA").replace(/,/g, " ")}`}
            />
            <Tooltip
              cursor={{ fill: "rgba(255, 45, 61, 0.08)" }}
              contentStyle={{
                backgroundColor: "#111113",
                borderColor: "#27272a",
                borderRadius: "10px",
                color: "#fff",
              }}
              formatter={(value: unknown) => [formatZar(Number(value ?? 0) * 100), "Revenue"]}
            />
            <Bar dataKey="rands" fill="#ef4444" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}