import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { members } from "@/db/schema";
import { requireSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSessionUser();
  const { id } = await params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId < 1) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const [member] = await db
    .select({ biometricEnrolledAt: members.biometricEnrolledAt })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);
  if (!member) return NextResponse.json({ error: "Member not found" }, { status: 404 });

  return NextResponse.json({ enrolledAt: member.biometricEnrolledAt });
}
