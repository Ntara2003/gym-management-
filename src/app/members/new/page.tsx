// src/app/members/new/page.tsx
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NewMemberForm } from "@/components/NewMemberForm";
import { logoutAction, requireSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewMemberPage() {
  const sessionUser = await requireSessionUser();

  return (
    <AppShell user={sessionUser} onLogout={logoutAction}>
      <div className="space-y-6">
        <div>
          <Link
            href="/members"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Members</span>
          </Link>
          <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white">
            Add New Member
          </h1>
          <p className="text-sm text-zinc-400">
            Capture their details, then continue to fingerprint enrollment on the scanner
          </p>
        </div>

        <NewMemberForm />
      </div>
    </AppShell>
  );
}
