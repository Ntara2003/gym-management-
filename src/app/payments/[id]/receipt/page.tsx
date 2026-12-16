import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { db } from "@/db";
import { members, memberships, payments, plans, users } from "@/db/schema";
import { requireSessionUser } from "@/lib/auth";
import { formatZaDate } from "@/lib/dates";
import { formatZar } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSessionUser();
  const { id } = await params;
  const paymentId = Number.parseInt(id, 10);
  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    notFound();
  }

  const [row] = await db
    .select({
      payment: payments,
      member: members,
      membership: memberships,
      plan: plans,
      receivedBy: users,
    })
    .from(payments)
    .innerJoin(members, eq(payments.memberId, members.id))
    .leftJoin(memberships, eq(payments.membershipId, memberships.id))
    .leftJoin(plans, eq(memberships.planId, plans.id))
    .innerJoin(users, eq(payments.receivedByUserId, users.id))
    .where(eq(payments.id, paymentId))
    .limit(1);

  if (!row) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#09090b] px-4 py-8 text-white print:bg-white print:text-black print:p-0">
      <div className="mx-auto max-w-xl">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link
            href="/payments"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Payments</span>
          </Link>
          <PrintButton />
        </div>

        <article className="panel-card rounded-2xl p-6 sm:p-8 print:border print:border-zinc-300 print:bg-white print:text-black print:shadow-none">
          <div className="flex items-start justify-between border-b border-[#27272a] pb-5 print:border-zinc-300">
            <div className="flex items-center gap-3">
              <img
                src="/images.jpeg"
                alt="Body Tone Gym logo"
                className="h-12 w-12 rounded object-contain print:hidden"
              />
              <div>
                <h1 className="font-display text-3xl font-bold uppercase tracking-wide">
                  Body Tone Gym
                </h1>
                <p className="text-xs text-zinc-400 print:text-zinc-600">
                  South Africa (Est. 2024) • Official Payment Receipt
                </p>
              </div>
            </div>

            <div className="text-right">
              <div className="text-xs uppercase text-zinc-400 print:text-zinc-600">Receipt #</div>
              <div className="font-mono text-sm font-bold">{row.payment.receiptNumber}</div>
            </div>
          </div>

          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-zinc-400 print:text-zinc-600">Date Paid</dt>
              <dd className="font-medium">{formatZaDate(row.payment.paidAt)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-400 print:text-zinc-600">Member</dt>
              <dd className="font-semibold">{row.member.fullName}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-400 print:text-zinc-600">Phone</dt>
              <dd>{row.member.phone}</dd>
            </div>
            {row.plan && (
              <div className="flex justify-between">
                <dt className="text-zinc-400 print:text-zinc-600">Plan</dt>
                <dd>{row.plan.name}</dd>
              </div>
            )}
            {row.membership && (
              <div className="flex justify-between">
                <dt className="text-zinc-400 print:text-zinc-600">Membership Period</dt>
                <dd>
                  {formatZaDate(row.membership.startDate)} – {formatZaDate(row.membership.endDate)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-zinc-400 print:text-zinc-600">Payment Method</dt>
              <dd className="uppercase font-semibold">{row.payment.method}</dd>
            </div>
            {row.payment.reference && (
              <div className="flex justify-between">
                <dt className="text-zinc-400 print:text-zinc-600">Reference</dt>
                <dd>{row.payment.reference}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-zinc-400 print:text-zinc-600">Received By</dt>
              <dd>{row.receivedBy.name}</dd>
            </div>
          </dl>

          <div className="mt-6 flex items-center justify-between border-t border-[#27272a] pt-5 print:border-zinc-300">
            <span className="font-display text-2xl font-bold uppercase">Total Paid (ZAR)</span>
            <span className="font-display text-4xl font-bold tabular-nums-zar text-[#2dffa0] print:text-black">
              {formatZar(row.payment.amountCents)}
            </span>
          </div>

          <p className="mt-6 text-center text-xs text-zinc-400 print:text-zinc-600">
            Thank you for training with Body Tone Gym. Keep this receipt for your records.
          </p>
        </article>
      </div>
    </div>
  );
}