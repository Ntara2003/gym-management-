// src/app/reports/page.tsx
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { members, payments } from "@/db/schema";
import { logoutAction, requireSessionUser } from "@/lib/auth";
import { toJohannesburgDateString } from "@/lib/dates";
import { formatZar } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const sessionUser = await requireSessionUser();
  if (sessionUser.role !== "owner") {
    redirect("/dashboard");
  }

  const [allPayments, allMembers] = await Promise.all([
    db.select().from(payments),
    db.select().from(members),
  ]);

  const revenueByMethod = new Map<"cash" | "card" | "eft", number>([
    ["cash", 0],
    ["card", 0],
    ["eft", 0],
  ]);
  const revenueByMonth = new Map<string, number>();

  for (const p of allPayments) {
    revenueByMethod.set(p.method, (revenueByMethod.get(p.method) ?? 0) + p.amountCents);
    const ym = toJohannesburgDateString(new Date(p.paidAt)).slice(0, 7);
    revenueByMonth.set(ym, (revenueByMonth.get(ym) ?? 0) + p.amountCents);
  }

  const newMembersByMonth = new Map<string, number>();
  for (const m of allMembers) {
    const ym = m.joinedAt.slice(0, 7);
    newMembersByMonth.set(ym, (newMembersByMonth.get(ym) ?? 0) + 1);
  }

  const monthsSorted = Array.from(
    new Set([...revenueByMonth.keys(), ...newMembersByMonth.keys()])
  )
    .sort()
    .reverse();

  return (
    <AppShell user={sessionUser} onLogout={logoutAction}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white">
              Financial &amp; Member Reports
            </h1>
            <p className="text-sm text-zinc-400">Owner only • ZAR totals &amp; CSV exports</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/api/reports/export?type=payments"
              className="btn-brand-gradient inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
            >
              <Download className="h-4 w-4" />
              <span>Export Payments CSV</span>
            </a>
            <a
              href="/api/reports/export?type=members"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#111113] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:border-[#ef4444]"
            >
              <Download className="h-4 w-4" />
              <span>Export Members CSV</span>
            </a>
          </div>
        </div>

        {/* By Payment Method */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {(["cash", "card", "eft"] as const).map((method) => (
            <div key={method} className="panel-card rounded-xl p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {method === "card" ? "Card Machine" : method.toUpperCase()}
              </div>
              <div className="mt-1 font-display text-3xl font-bold tabular-nums-zar text-[#2dffa0]">
                {formatZar(revenueByMethod.get(method) ?? 0)}
              </div>
            </div>
          ))}
        </div>

        {/* Monthly Breakdown */}
        <div className="panel-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#27272a] bg-[#09090b]/60 text-xs uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Month (YYYY-MM)</th>
                <th className="px-4 py-3">New Members</th>
                <th className="px-4 py-3 text-right">Revenue (ZAR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272a]/60">
              {monthsSorted.map((ym) => (
                <tr key={ym} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-medium text-white">{ym}</td>
                  <td className="px-4 py-3 tabular-nums-zar text-zinc-200">
                    {newMembersByMonth.get(ym) ?? 0}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums-zar text-[#2dffa0]">
                    {formatZar(revenueByMonth.get(ym) ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}