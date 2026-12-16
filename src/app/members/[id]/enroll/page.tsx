import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowLeft, Fingerprint } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BiometricEnrollmentForm } from "@/components/BiometricEnrollmentForm";
import { logoutAction, requireSessionUser } from "@/lib/auth";
import { db } from "@/db";
import { members } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function MemberBiometricEnrollmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireSessionUser();
  const { id } = await params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId < 1) notFound();

  const [member] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
  if (!member) notFound();
  return (
    <AppShell user={user} onLogout={logoutAction}>
      <div className="mx-auto max-w-2xl space-y-6">
        <Link
          href={`/members/${member.id}`}
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Member profile
        </Link>

        <section className="panel-card rounded-2xl p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#ef4444]/15 text-[#ef4444]">
              <Fingerprint className="h-7 w-7" />
            </div>
            <div>
              <p className="text-sm uppercase tracking-widest text-[#ef4444]">
                {member.biometricEnrolledAt ? "Update access" : "Next step"}
              </p>
              <h1 className="font-display text-3xl font-bold">
                {member.biometricEnrolledAt ? "Re-enroll fingerprint" : "Enroll fingerprint"}
              </h1>
            </div>
          </div>

          <p className="text-zinc-300">
            Enroll <strong className="text-white">{member.fullName}</strong> on the scanner using
            the member ID below. You can return here to enroll or replace their fingerprint later.
          </p>

          <div className="my-6 rounded-2xl border border-white/10 bg-black/30 p-5 text-center">
            <p className="text-xs uppercase tracking-widest text-zinc-400">Scanner user ID</p>
            <p className="mt-1 font-display text-4xl font-bold text-white">
              {member.biometricUserId ?? "Not assigned"}
            </p>
          </div>

          <div
            className="fingerprint-scan-stage mb-6"
            role="img"
            aria-label="Fingerprint scan animation. Place the member's finger on the physical scanner to enroll."
          >
            <span className="fingerprint-scan-label">Place finger on scanner</span>
            <div className="fingerprint-scan-sensor">
              <Fingerprint className="fingerprint-scan-icon" aria-hidden="true" />
              <span className="fingerprint-scan-beam" />
            </div>
            <span className="fingerprint-scan-hint">Follow the scanner prompts</span>
          </div>

          <ol className="mb-6 list-inside list-decimal space-y-2 text-sm text-zinc-300">
            <li>Open enrollment or replace mode on the fingerprint scanner.</li>
            <li>Enter the scanner user ID shown above.</li>
            <li>Have the member scan the same finger as prompted by the scanner.</li>
            <li>Keep this page open; it continues automatically after scanner confirmation reaches the app.</li>
          </ol>

          <p className="mb-5 text-xs text-zinc-500">
            A fingerprint match grants entry only when this member also has an active membership.
          </p>

          <BiometricEnrollmentForm
            memberId={member.id}
            lastEnrolledAt={member.biometricEnrolledAt}
            hasConsent={Boolean(member.biometricConsentAt)}
          />
        </section>
      </div>
    </AppShell>
  );
}
