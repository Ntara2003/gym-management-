import { describe, expect, it } from "vitest";
import {
  canEnter,
  computeRenewalDates,
  getDisplayMembershipStatus,
  isDuplicateCheckinWithinTwoHours,
  type MembershipInput,
} from "./membership";
import { formatZar } from "./money";

describe("formatZar", () => {
  it("formats South African Rand in en-ZA without decimals by default", () => {
    expect(formatZar(125_000)).toBe("R1 250");
    expect(formatZar(45_000)).toBe("R450");
    expect(formatZar(420_000)).toBe("R4 200");
  });

  it("supports optional decimal cents", () => {
    expect(formatZar(125_050, true)).toBe("R1 250,50");
  });
});

describe("canEnter", () => {
  const baseMember = { id: 1, status: "active" as const };
  const sampleDate = new Date("2026-06-15T10:00:00+02:00");

  it("denies unknown_user when member is null or undefined", () => {
    const res = canEnter(null, [], sampleDate, 0);
    expect(res.allow).toBe(false);
    expect(res.reason).toBe("unknown_user");
    expect(res.paymentStatus).toBe("UNKNOWN");
  });

  it("denies member_frozen even when membership dates are current", () => {
    const m: MembershipInput = {
      id: 10,
      memberId: 1,
      planId: 1,
      startDate: "2026-06-01",
      endDate: "2026-06-30",
      status: "active",
    };
    const res = canEnter({ id: 1, status: "frozen" }, [m], sampleDate, 0);
    expect(res.allow).toBe(false);
    expect(res.reason).toBe("member_frozen");
    expect(res.paymentStatus).toBe("FROZEN");
  });

  it("denies member_cancelled even when membership dates are current", () => {
    const m: MembershipInput = {
      id: 11,
      memberId: 1,
      planId: 1,
      startDate: "2026-06-01",
      endDate: "2026-06-30",
      status: "active",
    };
    const res = canEnter({ id: 1, status: "cancelled" }, [m], sampleDate, 0);
    expect(res.allow).toBe(false);
    expect(res.reason).toBe("member_cancelled");
    expect(res.paymentStatus).toBe("CANCELLED");
  });

  it("allows entry on exact expiry day and marks EXPIRING with 0 days left", () => {
    const m: MembershipInput = {
      id: 12,
      memberId: 1,
      planId: 1,
      startDate: "2026-05-16",
      endDate: "2026-06-15",
      status: "active",
    };
    const res = canEnter(baseMember, [m], sampleDate, 0);
    expect(res.allow).toBe(true);
    expect(res.reason).toBe("ok");
    expect(res.paymentStatus).toBe("EXPIRING");
    expect(res.daysLeft).toBe(0);
    expect(res.validUntil).toBe("2026-06-15");
  });

  it("returns EXPIRING when 7 days or fewer remain and PAID when more than 7 days remain", () => {
    const expiringM: MembershipInput = {
      id: 13,
      memberId: 1,
      planId: 1,
      startDate: "2026-05-23",
      endDate: "2026-06-22", // 7 days after 2026-06-15
      status: "active",
    };
    const expiringRes = canEnter(baseMember, [expiringM], sampleDate, 0);
    expect(expiringRes.allow).toBe(true);
    expect(expiringRes.paymentStatus).toBe("EXPIRING");
    expect(expiringRes.daysLeft).toBe(7);

    const paidM: MembershipInput = {
      id: 14,
      memberId: 1,
      planId: 2,
      startDate: "2026-06-01",
      endDate: "2026-07-15", // 30 days left
      status: "active",
    };
    const paidRes = canEnter(baseMember, [paidM], sampleDate, 0);
    expect(paidRes.allow).toBe(true);
    expect(paidRes.paymentStatus).toBe("PAID");
    expect(paidRes.daysLeft).toBe(30);
  });

  it("honours graceDays after membership endDate when graceDays > 0", () => {
    const expiredM: MembershipInput = {
      id: 15,
      memberId: 1,
      planId: 1,
      startDate: "2026-05-12",
      endDate: "2026-06-11", // 4 days ago
      status: "active",
    };
    const withoutGrace = canEnter(baseMember, [expiredM], sampleDate, 0);
    expect(withoutGrace.allow).toBe(false);
    expect(withoutGrace.reason).toBe("membership_expired");
    expect(withoutGrace.paymentStatus).toBe("OVERDUE");

    const withGrace = canEnter(baseMember, [expiredM], sampleDate, 5);
    expect(withGrace.allow).toBe(true);
    expect(withGrace.reason).toBe("ok");
  });

  it("returns no_membership when active member has no memberships", () => {
    const res = canEnter(baseMember, [], sampleDate, 0);
    expect(res.allow).toBe(false);
    expect(res.reason).toBe("no_membership");
    expect(res.paymentStatus).toBe("OVERDUE");
  });
});

describe("Renewals, display status & 2-hour duplicate check-in", () => {
  it("extends from current endDate + 1 when renewing an active membership", () => {
    const now = new Date("2026-06-10T09:00:00+02:00");
    // Quarterly (90 days) renewed while active ending 2026-06-20 -> starts 2026-06-21
    const quarterly = computeRenewalDates("2026-06-20", 90, now);
    expect(quarterly.startDate).toBe("2026-06-21");
    expect(quarterly.endDate).toBe("2026-09-18");

    // Annual (365 days)
    const annual = computeRenewalDates("2026-06-20", 365, now);
    expect(annual.startDate).toBe("2026-06-21");
    expect(annual.endDate).toBe("2027-06-20");
  });

  it("starts from today when renewing an already expired membership", () => {
    const now = new Date("2026-06-15T14:00:00+02:00");
    const renewed = computeRenewalDates("2026-06-01", 30, now);
    expect(renewed.startDate).toBe("2026-06-15");
    expect(renewed.endDate).toBe("2026-07-14");
  });

  it("derives Active, Expiring, and Overdue statuses accurately", () => {
    const now = new Date("2026-06-15T12:00:00+02:00");
    expect(getDisplayMembershipStatus("2026-07-20", "active", now).status).toBe("Active");
    expect(getDisplayMembershipStatus("2026-06-20", "active", now).status).toBe("Expiring");
    expect(getDisplayMembershipStatus("2026-06-14", "active", now).status).toBe("Overdue");
  });

  it("detects duplicate check-ins strictly within 2 hours", () => {
    const now = new Date("2026-06-15T12:00:00+02:00");
    expect(isDuplicateCheckinWithinTwoHours("2026-06-15T10:30:00+02:00", now)).toBe(true);
    expect(isDuplicateCheckinWithinTwoHours("2026-06-15T09:59:59+02:00", now)).toBe(false);
  });
});