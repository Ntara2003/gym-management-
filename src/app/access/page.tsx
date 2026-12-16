// src/app/access/page.tsx
import { desc, eq } from "drizzle-orm";
import { overrideLetInOnce } from "@/actions/access";
import { AccessFeedClient } from "@/components/AccessFeedClient";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { accessEvents, devices, members, users } from "@/db/schema";
import { getInGymTodayCount } from "@/lib/access/adapter";
import { logoutAction, requireSessionUser } from "@/lib/auth";
import { toJohannesburgDateString } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function AccessFeedPage() {
  const sessionUser = await requireSessionUser();
  const todayStr = toJohannesburgDateString();

  const rows = await db
    .select({
      id: accessEvents.id,
      occurredAt: accessEvents.occurredAt,
      result: accessEvents.result,
      reason: accessEvents.reason,
      paymentStatusAtScan: accessEvents.paymentStatusAtScan,
      biometricUserId: accessEvents.biometricUserId,
      overrideReason: accessEvents.overrideReason,
      memberId: members.id,
      memberName: members.fullName,
      hasPhoto: members.photoPath,
      deviceName: devices.name,
      overrideByName: users.name,
    })
    .from(accessEvents)
    .leftJoin(members, eq(accessEvents.memberId, members.id))
    .innerJoin(devices, eq(accessEvents.deviceId, devices.id))
    .leftJoin(users, eq(accessEvents.overrideByUserId, users.id))
    .orderBy(desc(accessEvents.id))
    .limit(100);

  const initialEvents = rows.map((r) => ({
    ...r,
    hasPhoto: Boolean(r.hasPhoto),
  }));

  const inGymTodayCount = await getInGymTodayCount();

  return (
    <AppShell user={sessionUser} onLogout={logoutAction}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white">
              Biometric Access Feed
            </h1>
            <p className="text-sm text-zinc-400">
              Live gate events • Auto-refreshes every 5 seconds • In gym today:{" "}
              <strong className="text-[#2dffa0] tabular-nums-zar">{inGymTodayCount}</strong>
            </p>
          </div>
        </div>

        <AccessFeedClient
          initialEvents={initialEvents}
          defaultDate={todayStr}
          onOverrideOnce={overrideLetInOnce}
        />
      </div>

    </AppShell>
  );
}
