import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { MemberBillingForm } from "@/components/MemberBillingForm";
import { MemberStatusControls } from "@/components/MemberStatusControls";
import { db } from "@/db";
import { accessEvents, checkins, members, memberships, payments, plans } from "@/db/schema";
import { logoutAction, requireSessionUser } from "@/lib/auth";
import { formatZaDate } from "@/lib/dates";
import { formatZar } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireSessionUser();
  const { id } = await params;
  const memberId = Number(id);
  const [member] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
  if (!member) notFound();

  const [membershipRows, paymentRows, checkinRows, eventRows, planList] = await Promise.all([
    db
      .select({ membership: memberships, plan: plans })
      .from(memberships)
      .leftJoin(plans, eq(memberships.planId, plans.id))
      .where(eq(memberships.memberId, memberId))
      .orderBy(desc(memberships.endDate)),
    db.select().from(payments).where(eq(payments.memberId, memberId)).orderBy(desc(payments.paidAt)).limit(10),
    db.select().from(checkins).where(eq(checkins.memberId, memberId)).orderBy(desc(checkins.checkedInAt)).limit(8),
    db.select().from(accessEvents).where(eq(accessEvents.memberId, memberId)).orderBy(desc(accessEvents.occurredAt)).limit(8),
    db.select().from(plans).where(eq(plans.active, true)),
  ]);

  return (
    <AppShell user={user} onLogout={logoutAction}>
      <div className="mx-auto max-w-5xl space-y-5">
        <Link href="/members" className="text-sm text-[#dc2626]">← Members</Link>

        <section className="panel-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center gap-5">
            <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-[#ef4444]/20 text-3xl font-bold">
              {member.photoPath ? (
                <img src={`/api/members/${member.id}/photo`} alt="Member" className="h-full w-full object-cover" />
              ) : (
                member.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")
              )}
            </div>
            <div>
              <h1 className="font-display text-4xl font-bold">{member.fullName}</h1>
              <p className="mt-1 text-zinc-400">{member.phone} · {member.email || "No email"}</p>
              <p className="mt-1 text-sm capitalize text-zinc-500">
                Status: {member.status} · Joined {member.joinedAt} · Biometric ID {member.biometricUserId ?? "not assigned"}
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                Fingerprint: {member.biometricEnrolledAt ? "Enrolled" : "Not enrolled"}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <MemberStatusControls memberId={member.id} status={member.status} canManage={user.role === "owner"} />
                <Link
                  href={`/members/${member.id}/enroll`}
                  className="btn-brand-gradient inline-flex rounded-xl px-4 py-2 text-sm font-semibold"
                >
                  {member.biometricEnrolledAt ? "Re-enroll fingerprint" : "Enroll fingerprint"}
                </Link>
              </div>
            </div>
          </div>
        </section>

        <MemberBillingForm memberId={memberId} plans={planList} hasMembership={membershipRows.length > 0} />

        <section className="panel-card rounded-2xl p-5">
          <h2 className="mb-3 font-display text-2xl font-bold">Membership history</h2>
          {membershipRows.length ? membershipRows.map(({ membership, plan }) => (
            <p key={membership.id} className="border-b border-white/5 py-2">
              {plan?.name} · {membership.startDate} to {membership.endDate} · <span className="capitalize">{membership.status}</span>
            </p>
          )) : <p className="text-zinc-400">No membership recorded yet.</p>}
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <div className="panel-card rounded-2xl p-5">
            <h3 className="font-display text-xl font-bold">Payments</h3>
            {paymentRows.map((payment) => (
              <p key={payment.id} className="mt-2 text-sm">
                {formatZar(payment.amountCents)} · {payment.method.toUpperCase()}<br />
                <Link className="text-[#dc2626]" href={`/payments/${payment.id}/receipt`}>{payment.receiptNumber}</Link>
              </p>
            ))}
          </div>
          <div className="panel-card rounded-2xl p-5">
            <h3 className="font-display text-xl font-bold">Recent check-ins</h3>
            {checkinRows.map((checkin) => (
              <p key={checkin.id} className="mt-2 text-sm">
                {formatZaDate(checkin.checkedInAt.slice(0, 10))} · {checkin.source}
              </p>
            ))}
          </div>
          <div className="panel-card rounded-2xl p-5">
            <h3 className="font-display text-xl font-bold">Access history</h3>
            {eventRows.map((event) => (
              <p key={event.id} className="mt-2 text-sm">{event.result.toUpperCase()} · {event.reason}</p>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
