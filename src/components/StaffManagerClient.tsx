// src/components/StaffManagerClient.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, UserPlus } from "lucide-react";
import { formatZaDate } from "@/lib/dates";

export interface StaffAccountRow {
  id: number;
  name: string;
  email: string;
  role: "owner" | "staff";
  active: boolean;
  createdAt: string;
}

export function StaffManagerClient({
  initialUsers,
  currentUserId,
  onCreateStaff,
  onToggleActive,
}: {
  initialUsers: StaffAccountRow[];
  currentUserId: number;
  onCreateStaff: (input: {
    name: string;
    email: string;
    password: string;
    role: "owner" | "staff";
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleActive: (userId: number, active: boolean) => Promise<{ ok: boolean; error?: string }>;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"owner" | "staff">("staff");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const res = await onCreateStaff({ name, email, password, role });
    setSubmitting(false);

    if (!res.ok) {
      setFeedback({ type: "err", text: res.error ?? "Failed to create account." });
      return;
    }

    setName("");
    setEmail("");
    setPassword("");
    setRole("staff");
    setFeedback({ type: "ok", text: "Account created." });
    router.refresh();
  };

  const handleToggle = async (userId: number, nextActive: boolean) => {
    setBusyId(userId);
    setFeedback(null);
    const res = await onToggleActive(userId, nextActive);
    setBusyId(null);

    if (!res.ok) {
      setFeedback({ type: "err", text: res.error ?? "Failed to update account status." });
      return;
    }

    setFeedback({
      type: "ok",
      text: nextActive ? "Account enabled." : "Account disabled.",
    });
    router.refresh();
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Add Staff Form */}
      <form
        onSubmit={handleCreate}
        className="panel-card space-y-4 rounded-xl p-5 lg:col-span-1 h-fit"
      >
        <div className="flex items-center gap-2 border-b border-[#27272a] pb-3">
          <UserPlus className="h-5 w-5 text-[#ef4444]" />
          <h2 className="font-display text-2xl font-bold uppercase text-white">Add Team Member</h2>
        </div>

        <div>
          <label htmlFor="staff-name" className="block text-xs font-semibold uppercase text-zinc-300">
            Full Name
          </label>
          <input
            id="staff-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Lungelo Sithole"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="staff-email" className="block text-xs font-semibold uppercase text-zinc-300">
            Email Address
          </label>
          <input
            id="staff-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="lungelo@bodytone.co.za"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="staff-password" className="block text-xs font-semibold uppercase text-zinc-300">
            Initial Password (min 12 chars)
          </label>
          <input
            id="staff-password"
            type="password"
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="12 characters minimum"
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="staff-role" className="block text-xs font-semibold uppercase text-zinc-300">
            Role
          </label>
          <select
            id="staff-role"
            value={role}
            onChange={(e) => setRole(e.target.value as "owner" | "staff")}
            className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
          >
            <option value="staff">Staff (Reception, Check-in, Payments, Access Feed)</option>
            <option value="owner">Owner (Full Access + Reports, Devices, Settings)</option>
          </select>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs font-medium ${
              feedback.type === "ok"
                ? "border-[#2dffa0]/40 bg-[#2dffa0]/10 text-[#2dffa0]"
                : "border-[#ef4444]/40 bg-[#ef4444]/10 text-[#ef4444]"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn-brand-gradient w-full rounded-lg px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-white transition disabled:opacity-50"
        >
          {submitting ? "Creating..." : "Create Account"}
        </button>
      </form>

      {/* Staff Accounts Table */}
      <div className="panel-card overflow-x-auto rounded-xl lg:col-span-2">
        <div className="flex items-center justify-between border-b border-[#27272a] px-5 py-4">
          <h2 className="font-display text-2xl font-bold uppercase text-white">Accounts</h2>
          <span className="text-xs text-zinc-400">{initialUsers.length} total</span>
        </div>

        {initialUsers.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-400">
            <ShieldAlert className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
            No staff accounts found. Create one using the form.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#27272a] bg-[#09090b]/60 text-xs uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272a]/60">
              {initialUsers.map((u) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">
                      {u.name} {u.id === currentUserId && <span className="text-xs text-[#ef4444]">(You)</span>}
                    </div>
                    <div className="text-xs text-zinc-400">{u.email}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="rounded bg-white/10 px-2 py-0.5 text-xs font-semibold uppercase text-zinc-200">
                      {u.role}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                        u.active
                          ? "bg-[#2dffa0]/15 text-[#2dffa0]"
                          : "bg-[#ef4444]/20 text-[#ef4444]"
                      }`}
                    >
                      {u.active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-400">
                    {formatZaDate(u.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => handleToggle(u.id, !u.active)}
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                        u.active
                          ? "border-[#ef4444]/50 bg-[#ef4444]/10 text-[#ef4444] hover:bg-[#ef4444]/20"
                          : "border-[#2dffa0]/50 bg-[#2dffa0]/10 text-[#2dffa0] hover:bg-[#2dffa0]/20"
                      }`}
                    >
                      {busyId === u.id
                        ? "Saving..."
                        : u.active
                        ? "Remove access"
                        : "Restore access"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
