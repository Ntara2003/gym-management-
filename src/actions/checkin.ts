// src/actions/checkin.ts
"use server";

import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { checkins, members, memberships } from "@/db/schema";
import { getGraceDaysSetting, getInGymTodayCount } from "@/lib/access/adapter";
import { requireSessionUser } from "@/lib/auth";
import { canEnter, isDuplicateCheckinWithinTwoHours } from "@/lib/membership";

const checkinSchema = z.object({
  memberId: z.number().int().positive(),
});

export async function recordManualCheckinAction(memberId: number) {
  const staffUser = await requireSessionUser();
  const parsed = checkinSchema.safeParse({ memberId });
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid member selection." };
  }

  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.id, parsed.data.memberId))
    .limit(1);

  if (!member) {
    return { ok: false as const, error: "Member not found." };
  }

  const memberMemberships = await db
    .select()
    .from(memberships)
    .where(eq(memberships.memberId, member.id));

  const graceDays = await getGraceDaysSetting();
  const now = new Date();
  const accessCheck = canEnter(member, memberMemberships, now, graceDays);

  if (!accessCheck.allow) {
    const blockedMsg =
      accessCheck.reason === "member_frozen"
        ? `Blocked: ${member.fullName} is frozen.`
        : accessCheck.reason === "member_cancelled"
        ? `Blocked: ${member.fullName}'s membership is cancelled.`
        : `Blocked: ${member.fullName}'s membership is expired or missing.`;

    return {
      ok: false as const,
      error: blockedMsg,
      paymentStatus: accessCheck.paymentStatus,
    };
  }

  const recentRows = await db
    .select()
    .from(checkins)
    .where(eq(checkins.memberId, member.id))
    .orderBy(desc(checkins.checkedInAt))
    .limit(1);

  const lastCheckedInAt = recentRows[0]?.checkedInAt ?? null;
  if (isDuplicateCheckinWithinTwoHours(lastCheckedInAt, now)) {
    const count = await getInGymTodayCount(now);
    return {
      ok: false as const,
      error: `${member.fullName} already checked in within the last 2 hours.`,
      inGymTodayCount: count,
    };
  }

  await db.insert(checkins).values({
    memberId: member.id,
    checkedInAt: now.toISOString(),
    source: "manual",
    recordedByUserId: staffUser.id,
  });

  const count = await getInGymTodayCount(now);
  revalidatePath("/checkin");
  revalidatePath("/dashboard");
  revalidatePath(`/members/${member.id}`);

  return {
    ok: true as const,
    message: `Checked in ${member.fullName} (${accessCheck.paymentStatus}).`,
    inGymTodayCount: count,
  };
}