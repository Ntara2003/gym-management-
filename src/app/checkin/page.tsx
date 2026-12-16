// src/app/checkin/page.tsx
import { asc } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { CheckinClient, type CheckinMemberCandidate } from "@/components/CheckinClient";
import { db } from "@/db";
import { members, memberships } from "@/db/schema";
import { getGraceDaysSetting, getInGymTodayCount } from "@/lib/access/adapter";
import { logoutAction, requireSessionUser } from "@/lib/auth";
import { canEnter } from "@/lib/membership";

export const dynamic = "force-dynamic";

export default async function CheckinPage() {
  const sessionUser = await requireSessionUser();
  const now = new Date();
  const graceDays = await getGraceDaysSetting();
  const inGymTodayCount = await getInGymTodayCount(now);

  const [allMembers, allMemberships] = await Promise.all([
    db.select().from(members).orderBy(asc(members.fullName)),
    db.select().from(memberships),
  ]);

  const byMember = new Map<number, typeof allMemberships>();
  for (const ms of allMemberships) {
    const list = byMember.get(ms.memberId) ?? [];
    list.push(ms);
    byMember.set(ms.memberId, list);
  }

  const candidates: CheckinMemberCandidate[] = allMembers.map((m) => {
    const check = canEnter(m, byMember.get(m.id) ?? [], now, graceDays);
    const statusNote = !check.allow
      ? check.reason === "member_frozen"
        ? "Frozen"
        : check.reason === "member_cancelled"
        ? "Cancelled"
        : "Expired / No plan"
      : check.validUntil
      ? `Until ${check.validUntil}`
      : "Active";

    return {
      id: m.id,
      fullName: m.fullName,
      phone: m.phone,
      memberStatus: m.status,
      photoPath: m.photoPath,
      canEnterNow: check.allow,
      paymentStatus: check.paymentStatus,
      statusNote,
    };
  });

  return (
    <AppShell user={sessionUser} onLogout={logoutAction}>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white">
            Manual Check-In
          </h1>
          <p className="text-sm text-zinc-400">
            Fast reception check-in • 2-hour duplicate guard • Blocks frozen or expired members
          </p>
        </div>

        <CheckinClient candidates={candidates} initialInGymCount={inGymTodayCount} />
      </div>
    </AppShell>
  );
}