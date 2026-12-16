// src/app/api/iclock/getrequest/route.ts
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { devices } from "@/db/schema";
import { verifyDeviceSecret, ZktecoPushAdapter } from "@/lib/access/adapter";
import { consumeRateLimit } from "@/lib/rate-limit";

const zkteco = new ZktecoPushAdapter();

export async function GET(request: Request) {
  const url = new URL(request.url);
  const serial = url.searchParams.get("SN")?.trim() ?? "";
  const secret = request.headers.get("x-device-secret")?.trim() ?? url.searchParams.get("secret") ?? "";

  if (!serial || serial.length > 100 || !secret || secret.length > 256) {
    return new Response("FAIL: AUTH REQUIRED", { status: 401 });
  }

  const rate = consumeRateLimit(`device-poll:${serial}`, 60, 10_000);
  if (!rate.allowed) return new Response("FAIL: RATE LIMITED", { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });

  const [device] = await db
    .select()
    .from(devices)
    .where(eq(devices.serialNumber, serial))
    .limit(1);

  if (!device || !verifyDeviceSecret(secret, device.secretHash)) {
    return new Response("FAIL: UNAUTHORIZED", { status: 401 });
  }
  if (!device.active) return new Response("FAIL: DEVICE INACTIVE", { status: 403 });

  await db
    .update(devices)
    .set({ lastSeenAt: new Date().toISOString() })
    .where(eq(devices.id, device.id));

  const cmdText = await zkteco.formatNextCommandForDevice(device.id);
  return new Response(cmdText, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
