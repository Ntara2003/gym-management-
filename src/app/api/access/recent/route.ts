import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { accessEvents, devices, members } from "@/db/schema";
import { buildInitials, getInGymTodayCount, humanDenyReason } from "@/lib/access/adapter";
import type { ScanPopupPayload } from "@/lib/access/bus";
import { getSessionUser } from "@/lib/auth";
import { settings } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
    const [stored] = await db.select().from(settings).where(eq(settings.key, "displayTokenHash")).limit(1);
    const expected = Buffer.from(stored?.value ?? "", "hex");
    const actual = Buffer.from(crypto.createHash("sha256").update(token).digest("hex"), "hex");
    if (!token || !stored || actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const rows = await db
    .select({
      ev: accessEvents,
      member: members,
      device: devices,
    })
    .from(accessEvents)
    .leftJoin(members, eq(accessEvents.memberId, members.id))
    .innerJoin(devices, eq(accessEvents.deviceId, devices.id))
    .orderBy(desc(accessEvents.id))
    .limit(20);

  const inGymTodayCount = await getInGymTodayCount();

  const events: ScanPopupPayload[] = rows.map(({ ev, member, device }) => {
    const hasPhoto = Boolean(member?.photoPath);
    return {
      eventId: ev.id,
      deviceId: device.id,
      deviceName: device.name,
      deviceSerial: device.serialNumber,
      memberId: member?.id ?? null,
      biometricUserId: ev.biometricUserId,
      fullName: member?.fullName ?? null,
      hasPhoto,
      photoUrl: member && hasPhoto ? `/api/members/${member.id}/photo` : null,
      initials: buildInitials(member?.fullName),
      occurredAt: ev.occurredAt,
      result: ev.result,
      reason: ev.reason,
      reasonMessage:
        ev.result === "allowed"
          ? ev.overrideReason
            ? `Override (${ev.overrideReason})`
            : "Access granted"
          : humanDenyReason(ev.reason, null),
      paymentStatus: ev.paymentStatusAtScan as ScanPopupPayload["paymentStatus"],
      planName: null,
      validUntil: null,
      daysLeft: null,
      amountDueCents: 0,
      inGymTodayCount,
    };
  });

  return NextResponse.json({ events, inGymTodayCount });
}