import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { subscribeToScanEvents, type ScanPopupPayload } from "@/lib/access/bus";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function isAuthorizedStream(request: Request): Promise<boolean> {
  const session = await getSessionUser();
  if (session) return true;

  const url = new URL(request.url);
  const token =
    url.searchParams.get("token")?.trim() ??
    request.headers.get("x-display-token")?.trim() ??
    "";
  if (!token) return false;

  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "displayTokenHash"))
    .limit(1);
  if (!row?.value) return false;

  const candidate = Buffer.from(crypto.createHash("sha256").update(token).digest("hex"), "hex");
  const expected = Buffer.from(row.value, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export async function GET(request: Request) {
  const allowed = await isAuthorizedStream(request);
  if (!allowed) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendEvent = (eventName: string, data: ScanPopupPayload | { ok: true }) => {
        controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      sendEvent("connected", { ok: true });

      unsubscribe = subscribeToScanEvents((payload) => {
        sendEvent("scan", payload);
      });

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keep-alive\n\n"));
        } catch {
          // Stream already closed
        }
      }, 15_000);
    },
    cancel() {
      if (unsubscribe) unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}