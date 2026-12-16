// src/app/payments/page.tsx
import { asc, desc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { PaymentsClient } from "@/components/PaymentsClient";
import { db } from "@/db";
import { members, payments, users } from "@/db/schema";
import { logoutAction, requireSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const sessionUser = await requireSessionUser();
  const [paymentRows, memberOptions] = await Promise.all([
    db
      .select({
        id: payments.id,
        receiptNumber: payments.receiptNumber,
        paidAt: payments.paidAt,
        amountCents: payments.amountCents,
        method: payments.method,
        reference: payments.reference,
        memberId: members.id,
        memberName: members.fullName,
        receivedByName: users.name,
      })
      .from(payments)
      .innerJoin(members, eq(payments.memberId, members.id))
      .innerJoin(users, eq(payments.receivedByUserId, users.id))
      .orderBy(desc(payments.id))
      .limit(200),
    db
      .select({ id: members.id, fullName: members.fullName })
      .from(members)
      .orderBy(asc(members.fullName)),
  ]);

  return (
    <AppShell user={sessionUser} onLogout={logoutAction}>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white">
            Payments &amp; Receipts
          </h1>
          <p className="text-sm text-zinc-400">
            Manual Cash, Card, and EFT records • All amounts in ZAR
          </p>
        </div>

        <PaymentsClient initialPayments={paymentRows} memberOptions={memberOptions} />
      </div>

    </AppShell>
  );
}
