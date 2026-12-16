"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setMemberStatusAction } from "@/actions/members";

export function MemberStatusControls({
  memberId,
  status,
  canManage,
}: {
  memberId: number;
  status: "active" | "frozen" | "cancelled";
  canManage: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();

  if (!canManage) return null;

  async function change(next: "active" | "frozen" | "cancelled") {
    if (next === "cancelled" && !confirm("Cancel this member’s access?")) return;
    start(async () => {
      const result = await setMemberStatusAction({ memberId, status: next });
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {status !== "frozen" && status !== "cancelled" && (
        <button disabled={pending} onClick={() => change("frozen")} className="rounded-lg border border-amber-500/40 px-3 py-2 text-sm text-amber-200">
          Freeze access
        </button>
      )}
      {status === "frozen" && (
        <button disabled={pending} onClick={() => change("active")} className="rounded-lg border border-emerald-500/40 px-3 py-2 text-sm text-emerald-200">
          Unfreeze
        </button>
      )}
      {status !== "cancelled" && (
        <button disabled={pending} onClick={() => change("cancelled")} className="rounded-lg border border-red-500/40 px-3 py-2 text-sm text-red-200">
          Cancel member
        </button>
      )}
      {error && <p role="alert" className="w-full text-sm text-red-300">{error}</p>}
    </div>
  );
}
