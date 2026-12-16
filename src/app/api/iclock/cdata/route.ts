// src/app/api/iclock/cdata/route.ts
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { RequestBodyTooLargeError } from "@/lib/http-body";
import { devices } from "@/db/schema";
import {
  processScanVerification,
  verifyDeviceSecret,
  ZktecoPushAdapter,
} from "@/lib/access/adapter";

const zkteco = new ZktecoPushAdapter();

export async function POST(request: Request) {
  const url = new URL(request.url);
  const serial = url.searchParams.get("SN")?.trim() ?? "";
  const table = url.searchParams.get("table")?.trim().toUpperCase() ?? "";
  const secret = request.headers.get("x-device-secret")?.trim() ?? url.searchParams.get("secret") ?? "";

  if (!serial || serial.length > 100 || !secret || secret.length > 256 || !table) {
    return new Response("FAIL: MISSING SN", { status: 400 });
  }

  const rate = consumeRateLimit(`device-cdata:${serial}`, 120, 10_000);
  if (!rate.allowed) return new Response("FAIL: RATE LIMITED", { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1024 * 1024) return new Response("FAIL: PAYLOAD TOO LARGE", { status: 413 });

  const [device] = await db
    .select()
    .from(devices)
    .where(eq(devices.serialNumber, serial))
    .limit(1);

  if (!device || !verifyDeviceSecret(secret, device.secretHash)) {
    return new Response("FAIL: UNAUTHORIZED", { status: 401 });
  }

  let parsed;
  try {
    parsed = await zkteco.parseEvent(request);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return new Response("FAIL: PAYLOAD TOO LARGE", { status: 413 });
    return new Response("FAIL: INVALID PAYLOAD", { status: 400 });
  }
  if (parsed) {
    await processScanVerification({
      deviceSerial: parsed.deviceSerial,
      biometricUserId: parsed.biometricUserId,
      occurredAt: parsed.occurredAt,
    });
  }

  return new Response("OK", { status: 200 });
}

export async function GET() {
  return NextResponse.json({ status: "ok", protocol: "zkteco-adms-cdata" });
}
