"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function BiometricEnrollmentForm({
  memberId,
  lastEnrolledAt,
  hasConsent,
}: {
  memberId: number;
  lastEnrolledAt: string | null;
  hasConsent: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("Waiting for the fingerprint scanner to confirm enrollment…");

  useEffect(() => {
    if (!hasConsent) return;
    let active = true;
    const previousTimestamp = lastEnrolledAt ? Date.parse(lastEnrolledAt) : 0;

    const checkEnrollment = async () => {
      try {
        const response = await fetch(`/api/members/${memberId}/biometric-status`, { cache: "no-store" });
        if (!response.ok) return;
        const result = (await response.json()) as { enrolledAt: string | null };
        const currentTimestamp = result.enrolledAt ? Date.parse(result.enrolledAt) : 0;
        if (active && currentTimestamp > previousTimestamp) {
          setMessage("Scanner confirmed fingerprint enrollment. Opening member profile…");
          router.replace(`/members/${memberId}`);
          router.refresh();
        }
      } catch {
        if (active) setMessage("Cannot reach the app right now. Waiting to reconnect to the scanner status…");
      }
    };

    void checkEnrollment();
    const timer = window.setInterval(() => void checkEnrollment(), 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hasConsent, lastEnrolledAt, memberId, router]);

  return (
    <div className="space-y-4">
      {!hasConsent ? (
        <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Biometric consent is not recorded for this member. Obtain and record consent before enrolling a fingerprint.
        </p>
      ) : (
        <div className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-zinc-300" role="status" aria-live="polite">
          <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-red-500" />
          {message}
          <p className="mt-2 text-xs text-zinc-500">
            This changes to enrolled only after the connected scanner reports a successful fingerprint registration.
          </p>
        </div>
      )}
    </div>
  );
}
