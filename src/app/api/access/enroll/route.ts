import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { devices, members } from "@/db/schema";
import { verifyDeviceSecret } from "@/lib/access/adapter";
import { readRequestText, RequestBodyTooLargeError } from "@/lib/http-body";
import { consumeRateLimit } from "@/lib/rate-limit";

const enrollmentSchema = z.object({
  deviceSerial: z.string().trim().min(1).max(100),
  biometricUserId: z.number().int().positive().max(2_147_483_647),
});

/** Called by the trusted scanner adapter only after the scanner confirms enrollment. */
export async function POST(request: Request) {
  const secret = request.headers.get("x-device-secret")?.trim() ?? "";
  if (!secret || secret.length > 256) {
    return NextResponse.json({ error: "Missing device secret" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(await readRequestText(request, 64 * 1024));
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = enrollmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid enrollment fields" }, { status: 400 });
  }

  const rate = consumeRateLimit(`device-enroll:${parsed.data.deviceSerial}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const [device] = await db
    .select()
    .from(devices)
    .where(eq(devices.serialNumber, parsed.data.deviceSerial))
    .limit(1);
  if (!device || !device.active || device.type !== "zkteco" || !verifyDeviceSecret(secret, device.secretHash)) {
    return NextResponse.json({ error: "Unauthorized or inactive scanner" }, { status: 401 });
  }

  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.biometricUserId, parsed.data.biometricUserId))
    .limit(1);
  if (!member) return NextResponse.json({ error: "Unknown biometric user ID" }, { status: 404 });
  if (!member.biometricConsentAt) {
    return NextResponse.json({ error: "Biometric consent is not recorded" }, { status: 403 });
  }

  const enrolledAt = new Date().toISOString();
  await db
    .update(members)
    .set({ biometricEnrolledAt: enrolledAt })
    .where(eq(members.id, member.id));

  return NextResponse.json({ enrolled: true, biometricUserId: member.biometricUserId, enrolledAt });
}
