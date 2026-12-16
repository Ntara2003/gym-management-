import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { devices } from "@/db/schema";
import { processScanVerification, verifyDeviceSecret } from "@/lib/access/adapter";
import { consumeRateLimit } from "@/lib/rate-limit";
import { readRequestText, RequestBodyTooLargeError } from "@/lib/http-body";

const verifySchema = z.object({
  deviceSerial: z.string().trim().min(1).max(100),
  biometricUserId: z.number().int().positive().max(2_147_483_647),
});

export async function POST(request: Request) {
  const secretHeader = request.headers.get("x-device-secret")?.trim() ?? "";
  if (!secretHeader || secretHeader.length > 256) {
    return NextResponse.json({ error: "Missing device secret" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = JSON.parse(await readRequestText(request, 64 * 1024));
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = verifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request fields", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const rate = consumeRateLimit(`device-verify:${parsed.data.deviceSerial}`, 60, 10_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
  }

  const [device] = await db
    .select()
    .from(devices)
    .where(eq(devices.serialNumber, parsed.data.deviceSerial))
    .limit(1);

  if (!device || !verifyDeviceSecret(secretHeader, device.secretHash)) {
    return NextResponse.json({ error: "Unauthorized device" }, { status: 401 });
  }

  const outcome = await processScanVerification({
    deviceSerial: parsed.data.deviceSerial,
    biometricUserId: parsed.data.biometricUserId,
  });

  return NextResponse.json(
    { allow: outcome.allow, reason: outcome.reason },
    { status: outcome.httpStatus }
  );
}
