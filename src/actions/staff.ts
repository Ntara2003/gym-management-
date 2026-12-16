"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireSessionUser } from "@/lib/auth";

const createStaffSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Valid email is required").max(180),
  password: z.string().min(12, "Password must be at least 12 characters").max(72)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long."),
  role: z.enum(["owner", "staff"]).default("staff"),
});

const toggleStaffSchema = z.object({
  userId: z.number().int().positive(),
  active: z.boolean(),
});

export async function createStaffUser(input: {
  name: string;
  email: string;
  password: string;
  role: "owner" | "staff";
}) {
  const actor = await requireSessionUser();
  if (actor.role !== "owner") {
    return { ok: false as const, error: "Only the owner can add staff accounts." };
  }

  const parsed = createStaffSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid staff details.",
    };
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing.length > 0) {
    return { ok: false as const, error: "A user with that email already exists." };
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  await db.insert(users).values({
    name: parsed.data.name,
    email: normalizedEmail,
    passwordHash,
    role: parsed.data.role,
    active: true,
    createdAt: new Date().toISOString(),
  });

  revalidatePath("/staff");
  return { ok: true as const };
}

export async function setStaffActiveStatus(userId: number, active: boolean) {
  const actor = await requireSessionUser();
  if (actor.role !== "owner") {
    return { ok: false as const, error: "Only the owner can update staff status." };
  }

  const parsed = toggleStaffSchema.safeParse({ userId, active });
  if (!parsed.success) {
    return { ok: false as const, error: "Invalid user selection." };
  }

  const [target] = await db
    .select()
    .from(users)
    .where(eq(users.id, parsed.data.userId))
    .limit(1);

  if (!target) {
    return { ok: false as const, error: "Staff account not found." };
  }

  if (!parsed.data.active && target.role === "owner") {
    const otherActiveOwners = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, "owner"), eq(users.active, true), ne(users.id, target.id)));

    if (otherActiveOwners.length === 0) {
      return {
        ok: false as const,
        error: "Cannot disable the last active owner account.",
      };
    }
  }

  await db
    .update(users)
    .set({ active: parsed.data.active })
    .where(eq(users.id, parsed.data.userId));

  revalidatePath("/staff");
  return { ok: true as const };
}
