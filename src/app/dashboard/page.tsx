import Link from "next/link";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { RevenueChart, type MonthlyRevenuePoint } from "@/components/RevenueChart";
import { db } from "@/db";
import { accessEvents, checkins, members, memberships, payments, plans } from "@/db/schema";
import { getInGymTodayCount } from "@/lib/access/adapter";
import { logoutAction, requireSessionUser } from "@/lib/auth";
import {
  addDaysToDateString,
  diffDaysBetweenDates,
  formatZaDate,
  toJohannesburgDateString,
} from "@/lib/dates";
import { getDisplayMembershipStatus } from "@/lib/membership";
import { formatZar } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const sessionUser = await requireSessionUser();
  const now = new Date();
  const todayStr = toJohannesburgDateString(now);
  const startOfDayIso = `${todayStr}T00:00:00.000+02:00`;
  const endOfDayIso = `${todayStr}T23:59:59.999+02:00`;

  const [allMembers, allMemberships, allPlans, allPayments, todayCheckins, todayAccess] =
    await Promise.all([
      db.select().from(members),
      db.select().from(memberships),
      db.select().from(plans),
      sessionUser.role === "owner" ? db.select().from(payments) : Promise.resolve([]),
      db
        .select()
        .from(checkins)
        .where(and(gte(checkins.checkedInAt, startOfDayIso), lte(checkins.checkedInAt, endOfDayIso))),
      db
        .select()
        .from(accessEvents)
        .where(
          and(gte(accessEvents.occurredAt, startOfDayIso), lte(accessEvents.occurredAt, endOfDayIso))
        ),
    ]);

  const planById = new Map(allPlans.map((p) => [p.id, p]));
  const latestMembershipByMember = new Map<number, (typeof allMemberships)[number]>();
  for (const ms of [...allMemberships].sort((a, b) => b.endDate.localeCompare(a.endDate))) {
    if (!latestMembershipByMember.has(ms.memberId)) {
      latestMembershipByMember.set(ms.memberId, ms);
    }
  }

  let activeMembershipsCount = 0;
  let overdueAmountCents = 0;
  const needsAttention: Array<{
    memberId: number;
    fullName: string;
    phone: string;
    label: "Overdue" | "Expiring";
    detail: string;
    amountDueCents: number;
  }> = [];

  for (const m of allMembers) {
    const latest = latestMembershipByMember.get(m.id);
    if (!latest) {
      if (m.status === "active") {
        needsAttention.push({
          memberId: m.id,
          fullName: m.fullName,
          phone: m.phone,
          label: "Overdue",
          detail: "No membership plan assigned",
          amountDueCents: 45000,
        });
      }
      continue;
    }

    const derived = getDisplayMembershipStatus(latest.endDate, latest.status, now);
    const planPrice = planById.get(latest.planId)?.priceCents ?? 45000;

    if (m.status === "active" && latest.status === "active" && latest.endDate >= todayStr) {
      activeMembershipsCount += 1;
    }

    if (m.status === "active") {
      if (derived.status === "Overdue") {
        overdueAmountCents += planPrice;
        const daysAgo = Math.abs(diffDaysBetweenDates(latest.endDate, todayStr));
        needsAttention.push({
          memberId: m.id,
          fullName: m.fullName,
          phone: m.phone,
          label: "Overdue",
          detail: `Expired ${daysAgo} ${daysAgo === 1 ? "day" : "days"} ago (${formatZaDate(latest.endDate)})`,
          amountDueCents: planPrice,
        });
      } else if (derived.status === "Expiring") {
        needsAttention.push({
          memberId: m.id,
          fullName: m.fullName,
          phone: m.phone,
          label: "Expiring",
          detail:
            derived.daysLeft === 0
              ? "Expires today"
              : `${derived.daysLeft} ${derived.daysLeft === 1 ? "day" : "days"} left`,
          amountDueCents: 0,
        });
      }
    }
  }

  const checkedInTodayCount = new Set(todayCheckins.map((c) => c.memberId)).size;
  const entriesTodayCount = todayAccess.filter((e) => e.result === "allowed").length;
  const deniedTodayCount = todayAccess.filter((e) => e.result === "denied").length;
  const inGymTodayCount = await getInGymTodayCount(now);

  // Last 6 months revenue in Africa/Johannesburg
  const sixMonthsData: MonthlyRevenuePoint[] = [];
  const [curY, curM] = todayStr.split("-").map(Number);
  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(curY, curM - 1 - offset, 1));
    const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("en-ZA", {
      timeZone: "UTC",
      month: "short",
    }).format(dt);

    const monthCents = allPayments
      .filter((p) => toJohannesburgDateString(new Date(p.paidAt)).startsWith(ym))
      .reduce((sum, p) => sum + p.amountCents, 0);

    sixMonthsData.push({ monthLabel: label, revenueCents: monthCents });
  }

  void sql;
  void desc;
  void eq;
  void addDaysToDateString;

  const kpis = [
    { label: "Total Members", value: String(allMembers.length), tone: "text-white" },
    { label: "Active Memberships", value: String(activeMembershipsCount), tone: "text-[#2dffa0]" },
    { label: "Checked In Today", value: String(checkedInTodayCount), tone: "text-white" },
    { label: "Entries Today (Gate)", value: String(entriesTodayCount), tone: "text-[#2dffa0]" },
    { label: "Denied Today", value: String(deniedTodayCount), tone: "text-[#ef4444]" },
    {
      label: "Overdue to Collect",
      value: formatZar(overdueAmountCents),
      tone: "text-[#ffc233] tabular-nums-zar",
    },
  ];

  return (
    <AppShell user={sessionUser} onLogout={logoutAction}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white">
              Gym Dashboard
            </h1>
            <p className="text-sm text-zinc-400">
              {formatZaDate(todayStr)} • Live in gym:{" "}
              <strong className="text-[#2dffa0] tabular-nums-zar">{inGymTodayCount}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/checkin"
              className="btn-brand-gradient rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider text-white"
            >
              Quick Check-In
            </Link>
            <Link
              href="/members/new"
              className="rounded-lg border border-[#27272a] bg-[#111113] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:border-[#ef4444]"
            >
              + New Member
            </Link>
          </div>
        </div>

        {/* KPI Cards with Top Gradient Accent Bar */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {kpis.filter((kpi) => sessionUser.role === "owner" || kpi.label !== "Overdue to Collect").map((kpi) => (
            <div key={kpi.label} className="panel-card relative overflow-hidden rounded-xl p-4">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#ef4444] to-[#dc2626]"
              />
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {kpi.label}
              </div>
              <div className={`mt-2 font-display text-3xl font-bold ${kpi.tone}`}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        {sessionUser.role === "owner" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <RevenueChart data={sixMonthsData} />
            </div>

          {/* Needs Attention */}
            <div className="panel-card rounded-xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                Needs Attention
              </h2>
              <span className="rounded-full bg-[#ef4444]/20 px-2.5 py-0.5 text-xs font-bold text-[#ef4444]">
                {needsAttention.length}
              </span>
            </div>

            {needsAttention.length === 0 ? (
              <p className="text-sm text-zinc-400">
                All active members are paid and current. No overdue or expiring alerts.
              </p>
            ) : (
              <ul className="divide-y divide-[#27272a]/60">
                {needsAttention.slice(0, 8).map((item) => (
                  <li key={item.memberId} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/members/${item.memberId}`}
                        className="truncate block text-sm font-semibold text-white hover:text-[#ef4444]"
                      >
                        {item.fullName}
                      </Link>
                      <div className="text-xs text-zinc-400">{item.detail}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                          item.label === "Overdue"
                            ? "bg-[#ef4444]/20 text-[#ef4444]"
                            : "bg-[#ffc233]/20 text-[#ffc233]"
                        }`}
                      >
                        {item.label}
                      </span>
                      <Link
                        href={`/members/${item.memberId}?renew=1`}
                        className="rounded bg-white/10 px-2 py-1 text-xs font-semibold text-white hover:bg-white/20"
                      >
                        Renew
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            </div>
          </div>
        )}
      </div>

    </AppShell>
  );
}
