"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accessEvents, checkins } from "@/db/schema";
import { requireSessionUser } from "@/lib/auth";

const overrideSchema = z.object({
  eventId: z.number().int().positive(),
  reason: z.string().trim().min(3).max(240),
});

export async function overrideLetInOnce(eventId: number, reason: string) {
  const user = await requireSessionUser();
  const parsed = overrideSchema.safeParse({ eventId, reason });
  if (!parsed.success) {
    return { ok: false as const, error: "Provide a valid override reason (min 3 characters)." };
  }

  const [ev] = await db
    .select()
    .from(accessEvents)
    .where(eq(accessEvents.id, parsed.data.eventId))
    .limit(1);

  if (!ev) {
    return { ok: false as const, error: "Access event not found." };
  }

  db.transaction((tx) => {
    tx
      .update(accessEvents)
      .set({
        result: "allowed",
        overrideByUserId: user.id,
        overrideReason: parsed.data.reason,
      })
      .where(eq(accessEvents.id, ev.id))
      .run();

    if (ev.memberId) {
      tx.insert(checkins).values({
        memberId: ev.memberId,
        checkedInAt: new Date().toISOString(),
        source: "manual",
        recordedByUserId: user.id,
      }).run();
    }
  });

  revalidatePath("/access");
  revalidatePath("/dashboard");
  revalidatePath("/checkin");
  return { ok: true as const };
}
