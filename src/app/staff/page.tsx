// src/app/staff/page.tsx
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { createStaffUser, setStaffActiveStatus } from "@/actions/staff";
import { AppShell } from "@/components/AppShell";
import { StaffManagerClient } from "@/components/StaffManagerClient";
import { db } from "@/db";
import { users } from "@/db/schema";
import { logoutAction, requireSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const sessionUser = await requireSessionUser();
  if (sessionUser.role !== "owner") {
    redirect("/dashboard");
  }
  const staffUsers = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.name));

  return (
    <AppShell user={sessionUser} onLogout={logoutAction}>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white">
            Staff &amp; Accounts
          </h1>
          <p className="text-sm text-zinc-400">
            Owner-only access control • Create accounts or remove sign-in access while keeping audit history
          </p>
        </div>

        <StaffManagerClient
          initialUsers={staffUsers}
          currentUserId={sessionUser.id}
          onCreateStaff={createStaffUser}
          onToggleActive={setStaffActiveStatus}
        />
      </div>
    </AppShell>
  );
}
