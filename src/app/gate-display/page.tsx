import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { ScanPopupOverlay } from "@/components/ScanPopupOverlay";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { getInGymTodayCount } from "@/lib/access/adapter";

export const dynamic = "force-dynamic";

export default async function GateDisplayPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = params.token?.trim() ?? "";

  const allSettings = await db.select().from(settings);
  const map = new Map(allSettings.map((s) => [s.key, s.value]));

  const storedHash = map.get("displayTokenHash") ?? "";
  let validToken = false;
  if (token && storedHash) {
    const a = Buffer.from(crypto.createHash("sha256").update(token).digest("hex"), "hex");
    const b = Buffer.from(storedHash, "hex");
    validToken = a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  if (!validToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090b] px-6 text-center text-white">
        <img src="/images.jpeg" alt="Body Tone Gym" className="mb-4 h-16 w-16 rounded object-contain" />
        <h1 className="font-display text-4xl font-bold uppercase text-white">
          Gate Display Token Required
        </h1>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          Open this screen with a valid display token (<code className="text-zinc-200">/gate-display?token=...</code>).
          Owners can generate or rotate the token under Settings.
        </p>
      </div>
    );
  }

  const inGymTodayCount = await getInGymTodayCount();
  const allowedDurationSec = Number.parseInt(map.get("allowedPopupSec") ?? "6", 10) || 6;
  const deniedDurationSec = Number.parseInt(map.get("deniedPopupSec") ?? "10", 10) || 10;
  const defaultSoundEnabled = (map.get("soundEnabledDefault") ?? "true") === "true";

  return (
    <ScanPopupOverlay
      mode="kiosk"
      displayToken={token}
      initialInGymCount={inGymTodayCount}
      allowedDurationSec={allowedDurationSec}
      deniedDurationSec={deniedDurationSec}
      defaultSoundEnabled={defaultSoundEnabled}
    />
  );
}