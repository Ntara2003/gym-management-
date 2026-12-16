// src/app/api/reports/export/route.ts
import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { members, payments } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { formatZar } from "@/lib/money";

function csvCell(val: string | number | null | undefined): string {
  const value = String(val ?? "");
  const str = /^[\s]*[=+@\-\t\r]/.test(value) ? `'${value}` : value;
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "owner") {
    return NextResponse.json({ error: "Forbidden: owner only" }, { status: 403 });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type");

  if (type === "members") {
    const rows = await db.select().from(members).orderBy(asc(members.id));
    const header = [
      "ID",
      "Full Name",
      "Phone",
      "Email",
      "Status",
      "Joined Date",
      "Biometric User ID",
    ]
      .map(csvCell)
      .join(",");

    const lines = rows.map((m) =>
      [m.id, m.fullName, m.phone, m.email, m.status, m.joinedAt, m.biometricUserId ?? ""]
        .map(csvCell)
        .join(",")
    );

    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="body-tone-members.csv"',
      },
    });
  }

  const rows = await db
    .select({
      receiptNumber: payments.receiptNumber,
      paidAt: payments.paidAt,
      memberName: members.fullName,
      method: payments.method,
      reference: payments.reference,
      amountCents: payments.amountCents,
    })
    .from(payments)
    .innerJoin(members, eq(payments.memberId, members.id))
    .orderBy(desc(payments.id));

  const header = ["Receipt Number", "Paid At", "Member", "Method", "Reference", "Amount (ZAR)"]
    .map(csvCell)
    .join(",");

  const lines = rows.map((p) =>
    [
      p.receiptNumber,
      p.paidAt,
      p.memberName,
      p.method,
      p.reference,
      formatZar(p.amountCents),
    ]
      .map(csvCell)
      .join(",")
  );

  return new NextResponse([header, ...lines].join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="body-tone-payments.csv"',
    },
  });
}
