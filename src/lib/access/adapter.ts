import crypto from "node:crypto";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accessEvents,
  checkins,
  deviceCommands,
  devices,
  members,
  memberships,
  plans,
  settings,
} from "@/db/schema";
import { toJohannesburgDateString } from "@/lib/dates";
import { canEnter, isDuplicateCheckinWithinTwoHours } from "@/lib/membership";
import { publishScanEvent, type ScanPopupPayload } from "./bus";
import { readRequestText, RequestBodyTooLargeError } from "@/lib/http-body";

export interface ParsedDeviceEvent {
  deviceSerial: string;
  biometricUserId: number;
  occurredAt: string;
}

/** Only a fingerprint verification record from a ZKTeco ATTLOG may reach access rules. */
export function parseZktecoFingerprintAttendance(
  serial: string | null,
  table: string | null,
  rawText: string
): ParsedDeviceEvent | null {
  if (!serial || table?.toUpperCase() !== "ATTLOG") return null;

  for (const line of rawText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
    const columns = line.split(/[\t,]/).map((value) => value.trim());
    const pinText = columns[0] ?? "";
    const timestampText = columns[1] ?? "";
    const verifyType = Number(columns[3]);
    if (!/^\d+$/.test(pinText) || !timestampText || verifyType !== 1) continue;

    const parsedDate = new Date(`${timestampText.replace(" ", "T")}+02:00`);
    if (Number.isNaN(parsedDate.getTime())) continue;
    return {
      deviceSerial: serial,
      biometricUserId: Number(pinText),
      occurredAt: parsedDate.toISOString(),
    };
  }
  return null;
}

export interface AccessHardwareAdapter {
  readonly type: "simulator" | "zkteco";
  enableUser(deviceId: number, biometricUserId: number): Promise<void>;
  disableUser(deviceId: number, biometricUserId: number): Promise<void>;
  parseEvent(request: Request): Promise<ParsedDeviceEvent | null>;
}

export function hashDeviceSecret(secret: string): string {
  return crypto.createHash("sha256").update(secret).digest("hex");
}

export function verifyDeviceSecret(secret: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashDeviceSecret(secret), "hex");
  const expected = Buffer.from(storedHash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function buildInitials(fullName: string | null | undefined): string {
  if (!fullName) return "??";
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function humanDenyReason(reason: string, daysLeft: number | null): string {
  switch (reason) {
    case "unknown_user":
      return "Fingerprint not recognised. Please speak to reception.";
    case "biometric_not_enrolled":
      return "Fingerprint enrollment is not confirmed. Please finish enrollment at reception.";
    case "member_frozen":
      return "Membership is currently frozen. See reception to unfreeze.";
    case "member_cancelled":
      return "Membership has been cancelled.";
    case "no_membership":
      return "No active membership found on file. Please sign up at reception.";
    case "membership_expired": {
      const daysAgo = daysLeft !== null && daysLeft < 0 ? Math.abs(daysLeft) : 0;
      return daysAgo > 0
        ? `Membership expired ${daysAgo} ${daysAgo === 1 ? "day" : "days"} ago. Please renew at reception.`
        : "Membership expired today. Please renew at reception.";
    }
    case "device_inactive":
      return "Scanner device is inactive. Contact reception.";
    default:
      return "Access denied. Please speak to reception.";
  }
}

export async function queueDeviceCommandForAllActiveDevices(
  command: "enable_user" | "disable_user",
  biometricUserId: number | null | undefined
): Promise<void> {
  if (!biometricUserId) return;
  const activeDevices = await db
    .select({ id: devices.id })
    .from(devices)
    .where(eq(devices.active, true));
  if (activeDevices.length === 0) return;

  const nowIso = new Date().toISOString();
  for (const dev of activeDevices) {
    await db.insert(deviceCommands).values({
      deviceId: dev.id,
      command,
      biometricUserId,
      status: "pending",
      createdAt: nowIso,
      sentAt: null,
    });
  }
}

export class SimulatorAdapter implements AccessHardwareAdapter {
  readonly type = "simulator" as const;

  async enableUser(deviceId: number, biometricUserId: number): Promise<void> {
    await db.insert(deviceCommands).values({
      deviceId,
      command: "enable_user",
      biometricUserId,
      status: "done",
      createdAt: new Date().toISOString(),
      sentAt: new Date().toISOString(),
    });
  }

  async disableUser(deviceId: number, biometricUserId: number): Promise<void> {
    await db.insert(deviceCommands).values({
      deviceId,
      command: "disable_user",
      biometricUserId,
      status: "done",
      createdAt: new Date().toISOString(),
      sentAt: new Date().toISOString(),
    });
  }

  async parseEvent(request: Request): Promise<ParsedDeviceEvent | null> {
    try {
      const body = await request.json();
      if (
        typeof body?.deviceSerial === "string" &&
        typeof body?.biometricUserId === "number" &&
        Number.isInteger(body.biometricUserId) &&
        body.biometricUserId > 0
      ) {
        return {
          deviceSerial: body.deviceSerial.trim(),
          biometricUserId: body.biometricUserId,
          occurredAt:
            typeof body.occurredAt === "string" ? body.occurredAt : new Date().toISOString(),
        };
      }
      return null;
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) throw error;
      return null;
    }
  }
}

/**
 * ZKTeco ADMS / Push Protocol adapter (/iclock/cdata and /iclock/getrequest).
 * Note: ZKTeco firmware variants differ slightly in ATTLOG field order and command syntax;
 * validate against your specific scanner firmware before production cutover.
 */
export class ZktecoPushAdapter implements AccessHardwareAdapter {
  readonly type = "zkteco" as const;

  async enableUser(deviceId: number, biometricUserId: number): Promise<void> {
    await db.insert(deviceCommands).values({
      deviceId,
      command: "enable_user",
      biometricUserId,
      status: "pending",
      createdAt: new Date().toISOString(),
      sentAt: null,
    });
  }

  async disableUser(deviceId: number, biometricUserId: number): Promise<void> {
    await db.insert(deviceCommands).values({
      deviceId,
      command: "disable_user",
      biometricUserId,
      status: "pending",
      createdAt: new Date().toISOString(),
      sentAt: null,
    });
  }

  async parseEvent(request: Request): Promise<ParsedDeviceEvent | null> {
    const url = new URL(request.url);
    const serial = url.searchParams.get("SN")?.trim();
    const table = url.searchParams.get("table");
    if (!serial || table?.toUpperCase() !== "ATTLOG") return null;

    const rawText = await readRequestText(request, 1024 * 1024);
    return parseZktecoFingerprintAttendance(serial, table, rawText);
  }

  async formatNextCommandForDevice(deviceId: number): Promise<string> {
    const pending = await db
      .select()
      .from(deviceCommands)
      .where(and(eq(deviceCommands.deviceId, deviceId), eq(deviceCommands.status, "pending")))
      .orderBy(asc(deviceCommands.id))
      .limit(1);

    const next = pending[0];
    if (!next) return "OK";

    const sentAt = new Date().toISOString();
    await db
      .update(deviceCommands)
      .set({ status: "sent", sentAt })
      .where(eq(deviceCommands.id, next.id));

    // ZKTeco push command syntax (verify against device firmware)
    if (next.command === "enable_user") {
      return `C:${next.id}:DATA UPDATE USERINFO PIN=${next.biometricUserId}\tPrivilege=0`;
    }
    return `C:${next.id}:DATA DELETE USERINFO PIN=${next.biometricUserId}`;
  }
}

export async function getGraceDaysSetting(): Promise<number> {
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "graceDays"))
    .limit(1);
  const parsed = Number.parseInt(rows[0]?.value ?? "0", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export async function getInGymTodayCount(now: Date = new Date()): Promise<number> {
  const todayStr = toJohannesburgDateString(now);
  const startOfDayIso = `${todayStr}T00:00:00.000+02:00`;
  const endOfDayIso = `${todayStr}T23:59:59.999+02:00`;

  const rows = await db
    .select({
      count: sql<number>`count(distinct ${checkins.memberId})`,
    })
    .from(checkins)
    .where(and(sql`${checkins.checkedInAt} >= ${startOfDayIso}`, sql`${checkins.checkedInAt} <= ${endOfDayIso}`));

  return Number(rows[0]?.count ?? 0);
}

export async function processScanVerification(params: {
  deviceSerial: string;
  biometricUserId: number;
  occurredAt?: string;
}): Promise<{
  httpStatus: number;
  allow: boolean;
  reason: string;
  payload?: ScanPopupPayload;
}> {
  const occurredAt = params.occurredAt ?? new Date().toISOString();
  const scanDate = new Date(occurredAt);
  const effectiveNow = Number.isNaN(scanDate.getTime()) ? new Date() : scanDate;

  const deviceRows = await db
    .select()
    .from(devices)
    .where(eq(devices.serialNumber, params.deviceSerial))
    .limit(1);

  const device = deviceRows[0];
  if (!device) {
    return { httpStatus: 404, allow: false, reason: "unknown_user" };
  }

  await db
    .update(devices)
    .set({ lastSeenAt: new Date().toISOString() })
    .where(eq(devices.id, device.id));

  const graceDays = await getGraceDaysSetting();

  const memberRows = await db
    .select()
    .from(members)
    .where(eq(members.biometricUserId, params.biometricUserId))
    .limit(1);
  const member = memberRows[0] ?? null;

  if (!device.active) {
    const [inserted] = await db
      .insert(accessEvents)
      .values({
        deviceId: device.id,
        memberId: member?.id ?? null,
        biometricUserId: params.biometricUserId,
        occurredAt,
        result: "denied",
        reason: "device_inactive",
        paymentStatusAtScan: member ? "UNKNOWN" : "UNKNOWN",
      })
      .returning();

    const inGymTodayCount = await getInGymTodayCount(effectiveNow);
    const payload: ScanPopupPayload = {
      eventId: inserted.id,
      deviceId: device.id,
      deviceName: device.name,
      deviceSerial: device.serialNumber,
      memberId: null,
      biometricUserId: params.biometricUserId,
      fullName: null,
      hasPhoto: false,
      photoUrl: null,
      initials: "??",
      occurredAt,
      result: "denied",
      reason: "device_inactive",
      reasonMessage: humanDenyReason("device_inactive", null),
      paymentStatus: "UNKNOWN",
      planName: null,
      validUntil: null,
      daysLeft: null,
      amountDueCents: 0,
      inGymTodayCount,
    };
    publishScanEvent(payload);
    return { httpStatus: 200, allow: false, reason: "device_inactive", payload };
  }

  const memberMemberships = member
    ? await db
        .select()
        .from(memberships)
        .where(eq(memberships.memberId, member.id))
    : [];

  const membershipDecision = canEnter(member, memberMemberships, effectiveNow, graceDays);
  const decision = member && !member.biometricEnrolledAt
    ? { ...membershipDecision, allow: false, reason: "biometric_not_enrolled" as const }
    : membershipDecision;

  let planName: string | null = null;
  let amountDueCents = 0;

  if (decision.activeMembership) {
    const planRows = await db
      .select()
      .from(plans)
      .where(eq(plans.id, decision.activeMembership.planId))
      .limit(1);
    planName = planRows[0]?.name ?? null;
    if (!decision.allow && decision.paymentStatus === "OVERDUE") {
      amountDueCents = planRows[0]?.priceCents ?? 0;
    }
  }

  let createdCheckin = false;
  const insertedEvent = db.transaction((tx) => {
    const ev = tx
      .insert(accessEvents)
      .values({
        deviceId: device.id,
        memberId: member?.id ?? null,
        biometricUserId: params.biometricUserId,
        occurredAt,
        result: decision.allow ? "allowed" : "denied",
        reason: decision.reason,
        paymentStatusAtScan: decision.paymentStatus,
      })
      .returning()
      .get();

    if (decision.allow && member) {
      const latestCheckins = tx
        .select()
        .from(checkins)
        .where(eq(checkins.memberId, member.id))
        .orderBy(sql`${checkins.checkedInAt} desc`)
        .limit(1)
        .all();

      const lastIso = latestCheckins[0]?.checkedInAt ?? null;
      if (!isDuplicateCheckinWithinTwoHours(lastIso, effectiveNow)) {
        tx.insert(checkins).values({
          memberId: member.id,
          checkedInAt: occurredAt,
          source: "gate",
          recordedByUserId: null,
        }).run();
        createdCheckin = true;
      }
    }

    return ev;
  });

  void createdCheckin;
  const inGymTodayCount = await getInGymTodayCount(effectiveNow);

  const hasPhoto = Boolean(member?.photoPath);
  const payload: ScanPopupPayload = {
    eventId: insertedEvent.id,
    deviceId: device.id,
    deviceName: device.name,
    deviceSerial: device.serialNumber,
    memberId: member?.id ?? null,
    biometricUserId: params.biometricUserId,
    fullName: member ? member.fullName : null,
    hasPhoto,
    photoUrl: member && hasPhoto ? `/api/members/${member.id}/photo` : null,
    initials: buildInitials(member?.fullName),
    occurredAt,
    result: decision.allow ? "allowed" : "denied",
    reason: decision.reason,
    reasonMessage: decision.allow
      ? "Membership verified. Enjoy your workout!"
      : humanDenyReason(decision.reason, decision.daysLeft),
    paymentStatus: decision.paymentStatus,
    planName,
    validUntil: decision.validUntil,
    daysLeft: decision.daysLeft,
    amountDueCents,
    inGymTodayCount,
  };

  publishScanEvent(payload);

  return {
    httpStatus: 200,
    allow: decision.allow,
    reason: decision.reason,
    payload,
  };
}

/**
 * Reconciles expired memberships every 15 minutes:
 * marks active memberships with endDate < today (in Africa/Johannesburg) as expired,
 * and if the member no longer has any valid active membership, queues disable_user.
 */
export async function reconcileExpiredMemberships(now: Date = new Date()): Promise<number> {
  const today = toJohannesburgDateString(now);
  const expiredRows = await db
    .select()
    .from(memberships)
    .where(and(eq(memberships.status, "active"), lte(memberships.endDate, sql`date(${today}, '-1 day')`)));

  if (expiredRows.length === 0) return 0;

  const affectedMemberIds = Array.from(new Set(expiredRows.map((r) => r.memberId)));
  await db
    .update(memberships)
    .set({ status: "expired" })
    .where(
      inArray(
        memberships.id,
        expiredRows.map((r) => r.id)
      )
    );

  const graceDays = await getGraceDaysSetting();
  for (const memberId of affectedMemberIds) {
    const [member] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
    if (!member) continue;
    const allM = await db
      .select()
      .from(memberships)
      .where(eq(memberships.memberId, memberId));
    const check = canEnter(member, allM, now, graceDays);
    if (!check.allow && member.biometricUserId) {
      await queueDeviceCommandForAllActiveDevices("disable_user", member.biometricUserId);
    }
  }

  return expiredRows.length;
}

const globalForCron = globalThis as typeof globalThis & {
  __btgExpiryCronStarted?: boolean;
};

if (!globalForCron.__btgExpiryCronStarted) {
  globalForCron.__btgExpiryCronStarted = true;
  const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
  setInterval(() => {
    reconcileExpiredMemberships().catch(() => {
      // Handled safely in background loop
    });
  }, FIFTEEN_MINUTES_MS);
}
