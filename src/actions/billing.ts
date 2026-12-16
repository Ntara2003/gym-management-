"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { members, memberships, payments, plans } from "@/db/schema";
import { queueDeviceCommandForAllActiveDevices } from "@/lib/access/adapter";
import { requireSessionUser } from "@/lib/auth";
import { addDaysToDateString, toJohannesburgDateString } from "@/lib/dates";
import { computeRenewalDates } from "@/lib/membership";

const paymentMethodSchema = z.enum(["cash", "card", "eft"]);

const signupPlanSchema = z.object({
  memberId: z.number().int().positive(),
  planId: z.number().int().positive(),
  method: paymentMethodSchema,
  reference: z.string().trim().max(120).optional().default(""),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const renewMembershipSchema = z.object({
  memberId: z.number().int().positive(),
  planId: z.number().int().positive(),
  method: paymentMethodSchema,
  reference: z.string().trim().max(120).optional().default(""),
});

const recordPaymentSchema = z.object({
  memberId: z.number().int().positive(),
  membershipId: z.number().int().positive().nullable().optional(),
  amountCents: z.number().int().positive("Amount must be greater than R0"),
  method: paymentMethodSchema,
  reference: z.string().trim().max(120).optional().default(""),
});

function generateReceiptNumber(now: Date = new Date()): string {
  const datePart = toJohannesburgDateString(now).replace(/-/g, "");
  const randPart = crypto.randomInt(100000, 999999);
  return `BTG-${datePart}-${randPart}`;
}

export async function signUpMemberToPlanAction(input: z.infer<typeof signupPlanSchema>) {
  const actor = await requireSessionUser();
  const parsed = signupPlanSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid sign-up details.",
    };
  }

  const now = new Date();
  const today = toJohannesburgDateString(now);
  const startDate = parsed.data.startDate ?? today;

  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.id, parsed.data.memberId))
    .limit(1);
  if (!member) return { ok: false as const, error: "Member not found." };

  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, parsed.data.planId))
    .limit(1);
  if (!plan || !plan.active) return { ok: false as const, error: "Selected plan is unavailable." };

  const endDate = addDaysToDateString(startDate, Math.max(0, plan.durationDays - 1));
  const receiptNumber = generateReceiptNumber(now);
  const paidAt = now.toISOString();

  const result = db.transaction((tx) => {
    // Supersede any prior active membership rows for this member so there is one current active record
    tx
      .update(memberships)
      .set({ status: "expired" })
      .where(eq(memberships.memberId, member.id))
      .run();

    const createdMembership = tx
      .insert(memberships)
      .values({
        memberId: member.id,
        planId: plan.id,
        startDate,
        endDate,
        status: "active",
      })
      .returning()
      .get();

    const createdPayment = tx
      .insert(payments)
      .values({
        memberId: member.id,
        membershipId: createdMembership.id,
        amountCents: plan.priceCents,
        method: parsed.data.method,
        reference: parsed.data.reference,
        receiptNumber,
        paidAt,
        receivedByUserId: actor.id,
      })
      .returning()
      .get();

    return { membership: createdMembership, payment: createdPayment };
  });

  if (member.status === "active" && endDate >= today && member.biometricUserId) {
    await queueDeviceCommandForAllActiveDevices("enable_user", member.biometricUserId);
  }

  revalidatePath(`/members/${member.id}`);
  revalidatePath("/members");
  revalidatePath("/payments");
  revalidatePath("/dashboard");

  return {
    ok: true as const,
    membershipId: result.membership.id,
    paymentId: result.payment.id,
    receiptNumber: result.payment.receiptNumber,
  };
}

export async function renewMembershipAction(input: z.infer<typeof renewMembershipSchema>) {
  const actor = await requireSessionUser();
  const parsed = renewMembershipSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid renewal input.",
    };
  }

  const now = new Date();
  const today = toJohannesburgDateString(now);

  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.id, parsed.data.memberId))
    .limit(1);
  if (!member) return { ok: false as const, error: "Member not found." };

  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, parsed.data.planId))
    .limit(1);
  if (!plan || !plan.active) return { ok: false as const, error: "Selected plan is unavailable." };

  const existingRows = await db
    .select()
    .from(memberships)
    .where(eq(memberships.memberId, member.id))
    .orderBy(desc(memberships.endDate));

  const latestEndDate = existingRows[0]?.endDate ?? today;
  const { startDate, endDate } = computeRenewalDates(latestEndDate, plan.durationDays, now);
  const receiptNumber = generateReceiptNumber(now);
  const paidAt = now.toISOString();

  const result = db.transaction((tx) => {
    tx
      .update(memberships)
      .set({ status: "expired" })
      .where(eq(memberships.memberId, member.id))
      .run();

    const createdMembership = tx
      .insert(memberships)
      .values({
        memberId: member.id,
        planId: plan.id,
        startDate,
        endDate,
        status: "active",
      })
      .returning()
      .get();

    const createdPayment = tx
      .insert(payments)
      .values({
        memberId: member.id,
        membershipId: createdMembership.id,
        amountCents: plan.priceCents,
        method: parsed.data.method,
        reference: parsed.data.reference,
        receiptNumber,
        paidAt,
        receivedByUserId: actor.id,
      })
      .returning()
      .get();

    return { membership: createdMembership, payment: createdPayment };
  });

  if (member.status === "active" && endDate >= today && member.biometricUserId) {
    await queueDeviceCommandForAllActiveDevices("enable_user", member.biometricUserId);
  }

  revalidatePath(`/members/${member.id}`);
  revalidatePath("/members");
  revalidatePath("/payments");
  revalidatePath("/dashboard");
  revalidatePath("/access");

  return {
    ok: true as const,
    membershipId: result.membership.id,
    paymentId: result.payment.id,
    receiptNumber: result.payment.receiptNumber,
  };
}

export async function recordPaymentAction(input: z.infer<typeof recordPaymentSchema>) {
  const actor = await requireSessionUser();
  const parsed = recordPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid payment details.",
    };
  }

  const [member] = await db
    .select({ id: members.id })
    .from(members)
    .where(eq(members.id, parsed.data.memberId))
    .limit(1);
  if (!member) return { ok: false as const, error: "Member not found." };

  const now = new Date();
  const receiptNumber = generateReceiptNumber(now);

  const [created] = await db
    .insert(payments)
    .values({
      memberId: member.id,
      membershipId: parsed.data.membershipId ?? null,
      amountCents: parsed.data.amountCents,
      method: parsed.data.method,
      reference: parsed.data.reference,
      receiptNumber,
      paidAt: now.toISOString(),
      receivedByUserId: actor.id,
    })
    .returning();

  revalidatePath("/payments");
  revalidatePath(`/members/${member.id}`);
  revalidatePath("/dashboard");

  return {
    ok: true as const,
    paymentId: created.id,
    receiptNumber: created.receiptNumber,
  };
}
