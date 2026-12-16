import {
  addDaysToDateString,
  diffDaysBetweenDates,
  toJohannesburgDateString,
} from "./dates";

export type MemberStatus = "active" | "frozen" | "cancelled";
export type MembershipRecordStatus = "active" | "expired" | "cancelled";
export type DisplayMembershipStatus = "Active" | "Expiring" | "Overdue";
export type PaymentStatus =
  | "PAID"
  | "EXPIRING"
  | "OVERDUE"
  | "FROZEN"
  | "CANCELLED"
  | "UNKNOWN";

export type DenyReason =
  | "unknown_user"
  | "biometric_not_enrolled"
  | "member_frozen"
  | "member_cancelled"
  | "no_membership"
  | "membership_expired"
  | "device_inactive";

export interface MemberInput {
  id: number;
  status: MemberStatus;
}

export interface MembershipInput {
  id: number;
  memberId: number;
  planId: number;
  startDate: string;
  endDate: string;
  status: MembershipRecordStatus;
}

export interface CanEnterResult {
  allow: boolean;
  reason: DenyReason | "ok";
  paymentStatus: PaymentStatus;
  validUntil: string | null;
  daysLeft: number | null;
  activeMembership: MembershipInput | null;
}

export function computeRenewalDates(
  currentEndDate: string,
  durationDays: number,
  now: Date = new Date()
): { startDate: string; endDate: string } {
  const today = toJohannesburgDateString(now);
  const stillCurrent = currentEndDate >= today;
  const startDate = stillCurrent ? addDaysToDateString(currentEndDate, 1) : today;
  const endDate = addDaysToDateString(startDate, Math.max(0, durationDays - 1));
  return { startDate, endDate };
}

export function getDisplayMembershipStatus(
  endDate: string,
  status: MembershipRecordStatus,
  now: Date = new Date()
): { status: DisplayMembershipStatus; daysLeft: number } {
  const today = toJohannesburgDateString(now);
  const daysLeft = diffDaysBetweenDates(today, endDate);
  if (status === "cancelled" || daysLeft < 0) {
    return { status: "Overdue", daysLeft };
  }
  if (daysLeft <= 7) {
    return { status: "Expiring", daysLeft };
  }
  return { status: "Active", daysLeft };
}

export function isDuplicateCheckinWithinTwoHours(
  lastCheckedInAtIso: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!lastCheckedInAtIso) return false;
  const diffMs = now.getTime() - new Date(lastCheckedInAtIso).getTime();
  return diffMs >= 0 && diffMs < 2 * 60 * 60 * 1000;
}

export function canEnter(
  member: MemberInput | null | undefined,
  memberships: MembershipInput[],
  now: Date = new Date(),
  graceDays = 0
): CanEnterResult {
  if (!member) {
    return {
      allow: false,
      reason: "unknown_user",
      paymentStatus: "UNKNOWN",
      validUntil: null,
      daysLeft: null,
      activeMembership: null,
    };
  }

  if (member.status === "frozen") {
    const latest = [...memberships].sort((a, b) => b.endDate.localeCompare(a.endDate))[0] ?? null;
    return {
      allow: false,
      reason: "member_frozen",
      paymentStatus: "FROZEN",
      validUntil: latest?.endDate ?? null,
      daysLeft: latest
        ? diffDaysBetweenDates(toJohannesburgDateString(now), latest.endDate)
        : null,
      activeMembership: latest,
    };
  }

  if (member.status === "cancelled") {
    const latest = [...memberships].sort((a, b) => b.endDate.localeCompare(a.endDate))[0] ?? null;
    return {
      allow: false,
      reason: "member_cancelled",
      paymentStatus: "CANCELLED",
      validUntil: latest?.endDate ?? null,
      daysLeft: latest
        ? diffDaysBetweenDates(toJohannesburgDateString(now), latest.endDate)
        : null,
      activeMembership: latest,
    };
  }

  const today = toJohannesburgDateString(now);
  const safeGrace = Math.max(0, Math.floor(graceDays));

  const validCandidates = memberships
    .filter((m) => m.status === "active" && m.startDate <= today)
    .map((m) => {
      const effectiveEndDate = addDaysToDateString(m.endDate, safeGrace);
      return {
        membership: m,
        effectiveEndDate,
        daysLeftFromEnd: diffDaysBetweenDates(today, m.endDate),
        daysLeftWithGrace: diffDaysBetweenDates(today, effectiveEndDate),
      };
    })
    .filter((item) => item.effectiveEndDate >= today)
    .sort((a, b) => b.effectiveEndDate.localeCompare(a.effectiveEndDate));

  if (validCandidates.length > 0) {
    const chosen = validCandidates[0];
    const daysLeft = Math.max(0, chosen.daysLeftFromEnd);
    const paymentStatus: PaymentStatus = daysLeft <= 7 ? "EXPIRING" : "PAID";
    return {
      allow: true,
      reason: "ok",
      paymentStatus,
      validUntil: chosen.membership.endDate,
      daysLeft,
      activeMembership: chosen.membership,
    };
  }

  const sortedAll = [...memberships].sort((a, b) => b.endDate.localeCompare(a.endDate));
  const latest = sortedAll[0] ?? null;

  if (!latest) {
    return {
      allow: false,
      reason: "no_membership",
      paymentStatus: "OVERDUE",
      validUntil: null,
      daysLeft: null,
      activeMembership: null,
    };
  }

  const daysAgo = diffDaysBetweenDates(latest.endDate, today);
  return {
    allow: false,
    reason: "membership_expired",
    paymentStatus: "OVERDUE",
    validUntil: latest.endDate,
    daysLeft: daysAgo > 0 ? -daysAgo : 0,
    activeMembership: latest,
  };
}
