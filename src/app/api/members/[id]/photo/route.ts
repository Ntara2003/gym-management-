import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { members, settings } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { readMemberPhotoBuffer } from "@/lib/photos";

async function canReadPhoto(request: Request): Promise<boolean> {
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

  const a = Buffer.from(crypto.createHash("sha256").update(token).digest("hex"), "hex");
  const b = Buffer.from(row.value, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const allowed = await canReadPhoto(request);
  if (!allowed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const memberId = Number.parseInt(id, 10);
  if (!Number.isInteger(memberId) || memberId <= 0) {
    return NextResponse.json({ error: "Invalid member ID" }, { status: 400 });
  }

  const [member] = await db
    .select({ photoPath: members.photoPath })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);

  if (!member?.photoPath) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const buf = await readMemberPhotoBuffer(member.photoPath);
  if (!buf) {
    return NextResponse.json({ error: "Photo file missing" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
