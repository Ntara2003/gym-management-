"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { members } from "@/db/schema";
import { queueDeviceCommandForAllActiveDevices } from "@/lib/access/adapter";
import { requireOwnerUser, requireSessionUser } from "@/lib/auth";
import { toJohannesburgDateString } from "@/lib/dates";
import { deleteMemberPhotoFile, saveProcessedMemberPhoto } from "@/lib/photos";

const createMemberSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(140),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().max(160).optional().or(z.literal("")),
  idNumber: z.string().trim().max(40).optional().or(z.literal("")),
  emergencyContactName: z.string().trim().min(2, "Emergency contact name is required").max(120),
  emergencyContactPhone: z.string().trim().min(6, "Emergency contact phone is required").max(30),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  consentChecked: z.boolean(),
  photoDataUrl: z.string().max(7_100_000).nullable().optional(),
});

function parseDataUrlImage(dataUrl: string): { buffer: Buffer; mimeType: string } | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], "base64"),
  };
}

export async function createMemberAction(input: z.infer<typeof createMemberSchema>) {
  await requireSessionUser();
  const parsed = createMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid member details.",
    };
  }

  if (!parsed.data.consentChecked) {
    return {
      ok: false as const,
      error: "Member consent is required before biometric gate enrollment.",
    };
  }

  const hasPhotoInput = Boolean(parsed.data.photoDataUrl);
  if (hasPhotoInput && !parsed.data.consentChecked) {
    return {
      ok: false as const,
      error: "Member must consent to photo and biometric use before saving a photo.",
    };
  }

  // Auto-assign next biometricUserId
  const [{ maxId }] = await db
    .select({ maxId: sql<number>`coalesce(max(${members.biometricUserId}), 1000)` })
    .from(members);
  const nextBiometricUserId = Number(maxId) + 1;

  const nowIso = new Date().toISOString();
  const consentTimestamp = parsed.data.consentChecked ? nowIso : null;

  const [created] = await db
    .insert(members)
    .values({
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      email: parsed.data.email ?? "",
      idNumber: parsed.data.idNumber ? parsed.data.idNumber : null,
      emergencyContactName: parsed.data.emergencyContactName,
      emergencyContactPhone: parsed.data.emergencyContactPhone,
      status: "active",
      notes: parsed.data.notes ?? "",
      joinedAt: toJohannesburgDateString(),
      photoPath: null,
      photoConsentAt: consentTimestamp,
      biometricUserId: nextBiometricUserId,
      biometricEnrolledAt: null,
      biometricConsentAt: consentTimestamp,
    })
    .returning();

  if (parsed.data.photoDataUrl) {
    const decoded = parseDataUrlImage(parsed.data.photoDataUrl);
    if (!decoded) {
      await deleteMemberPhotoFile(created.photoPath);
      await db.delete(members).where(eq(members.id, created.id));
      return { ok: false as const, error: "Unsupported photo encoding." };
    }

    const saved = await saveProcessedMemberPhoto({
      memberId: created.id,
      buffer: decoded.buffer,
      mimeType: decoded.mimeType,
    });

    if (!saved.ok) {
      await db.delete(members).where(eq(members.id, created.id));
      return { ok: false as const, error: saved.error };
    }

    await db
      .update(members)
      .set({ photoPath: saved.relativeFileName })
      .where(eq(members.id, created.id));
  }

  revalidatePath("/members");
  revalidatePath("/dashboard");
  return { ok: true as const, memberId: created.id };
}

export async function setMemberAccessBlockedAction(memberId: number, blocked: boolean) {
  await requireOwnerUser();
  const [member] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
  if (!member) {
    return { ok: false as const, error: "Member not found." };
  }

  // Blocking suspends gate access via status ("frozen" when blocked, "active" when unblocked)
  const nextStatus = blocked ? "frozen" : "active";
  await db.update(members).set({ status: nextStatus }).where(eq(members.id, member.id));

  if (member.biometricUserId) {
    await queueDeviceCommandForAllActiveDevices(
      blocked ? "disable_user" : "enable_user",
      member.biometricUserId
    );
  }

  revalidatePath(`/members/${member.id}`);
  revalidatePath("/members");
  revalidatePath("/dashboard");
  return { ok: true as const };
}
const statusSchema = z.object({memberId:z.number().int().positive(),status:z.enum(["active","frozen","cancelled"])});
export async function setMemberStatusAction(input:{memberId:number;status:"active"|"frozen"|"cancelled"}){
  await requireOwnerUser();const parsed=statusSchema.safeParse(input);if(!parsed.success)return {ok:false as const,error:"Invalid member status."};
  const [member]=await db.select().from(members).where(eq(members.id,parsed.data.memberId)).limit(1);if(!member)return {ok:false as const,error:"Member not found."};
  await db.update(members).set({status:parsed.data.status}).where(eq(members.id,member.id));
  if(member.biometricUserId)await queueDeviceCommandForAllActiveDevices(parsed.data.status==="active"?"enable_user":"disable_user",member.biometricUserId);
  revalidatePath(`/members/${member.id}`);revalidatePath("/members");revalidatePath("/dashboard");return {ok:true as const};
}
