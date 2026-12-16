// src/components/NewMemberForm.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createMemberAction } from "@/actions/members";
import { PhotoCaptureField } from "./PhotoCaptureField";

export function NewMemberForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!consentChecked) {
      setError("Record the member's biometric consent before continuing to fingerprint enrollment.");
      return;
    }

    setSubmitting(true);
    const res = await createMemberAction({
      fullName,
      phone,
      email,
      idNumber,
      emergencyContactName,
      emergencyContactPhone,
      notes,
      consentChecked,
      photoDataUrl,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    router.push(`/members/${res.memberId}/enroll`);
  };

  return (
    <form onSubmit={handleSubmit} className="panel-card space-y-5 rounded-xl p-6 max-w-2xl">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="m-name" className="block text-xs font-semibold uppercase text-zinc-300">
            Full Name &amp; Surname *
          </label>
          <input
            id="m-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Thabo Mokoena"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="m-phone" className="block text-xs font-semibold uppercase text-zinc-300">
            Phone Number *
          </label>
          <input
            id="m-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="082 555 0192"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="m-email" className="block text-xs font-semibold uppercase text-zinc-300">
            Email (Optional)
          </label>
          <input
            id="m-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="thabo@example.co.za"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="m-id" className="block text-xs font-semibold uppercase text-zinc-300">
            SA ID Number (Optional)
          </label>
          <input
            id="m-id"
            type="text"
            value={idNumber}
            onChange={(e) => setIdNumber(e.target.value)}
            placeholder="0001015800084"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="m-ec-name" className="block text-xs font-semibold uppercase text-zinc-300">
            Emergency Contact Name *
          </label>
          <input
            id="m-ec-name"
            type="text"
            required
            value={emergencyContactName}
            onChange={(e) => setEmergencyContactName(e.target.value)}
            placeholder="Lerato Mokoena"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="m-ec-phone" className="block text-xs font-semibold uppercase text-zinc-300">
            Emergency Contact Phone *
          </label>
          <input
            id="m-ec-phone"
            type="tel"
            required
            value={emergencyContactPhone}
            onChange={(e) => setEmergencyContactPhone(e.target.value)}
            placeholder="083 555 0144"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="m-notes" className="block text-xs font-semibold uppercase text-zinc-300">
          Notes
        </label>
        <textarea
          id="m-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional training or account notes..."
          className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
        />
      </div>

      <PhotoCaptureField onPhotoSelected={setPhotoDataUrl} />

      <label className="flex items-start gap-2.5 rounded-lg border border-[#27272a] bg-[#09090b]/60 p-3 text-xs text-zinc-200 cursor-pointer">
        <input
          type="checkbox"
          checked={consentChecked}
          onChange={(e) => setConsentChecked(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-[#27272a] accent-[#ef4444]"
        />
        <span>
          Member consented to photo and biometric use for Body Tone Gym gate access (POPIA). No raw
          fingerprint templates or images are stored by this app.
        </span>
      </label>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[#ef4444]/50 bg-[#ef4444]/15 px-3.5 py-2.5 text-xs font-medium text-[#ef4444]"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="btn-brand-gradient rounded-lg px-5 py-2.5 text-sm font-bold uppercase tracking-wider text-white transition disabled:opacity-50"
      >
        {submitting ? "Saving member..." : "Save & Continue to Fingerprint Enrollment"}
      </button>
    </form>
  );
}
