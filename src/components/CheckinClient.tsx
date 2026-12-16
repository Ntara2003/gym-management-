// src/components/CheckinClient.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Search, ShieldX, Users } from "lucide-react";
import { recordManualCheckinAction } from "@/actions/checkin";

export interface CheckinMemberCandidate {
  id: number;
  fullName: string;
  phone: string;
  memberStatus: "active" | "frozen" | "cancelled";
  photoPath: string | null;
  canEnterNow: boolean;
  paymentStatus: string;
  statusNote: string;
}

export function CheckinClient({
  candidates,
  initialInGymCount,
}: {
  candidates: CheckinMemberCandidate[];
  initialInGymCount: number;
}) {
  const [query, setQuery] = useState("");
  const [inGymCount, setInGymCount] = useState(initialInGymCount);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [banner, setBanner] = useState<{
    type: "ok" | "err";
    text: string;
    memberId?: number;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (m) => m.fullName.toLowerCase().includes(q) || m.phone.toLowerCase().includes(q)
    );
  }, [candidates, query]);

  const handleCheckin = async (member: CheckinMemberCandidate) => {
    setBusyId(member.id);
    setBanner(null);
    const res = await recordManualCheckinAction(member.id);
    setBusyId(null);

    if (typeof res.inGymTodayCount === "number") {
      setInGymCount(res.inGymTodayCount);
    }

    if (!res.ok) {
      setBanner({ type: "err", text: res.error, memberId: member.id });
      return;
    }

    setBanner({ type: "ok", text: res.message, memberId: member.id });
  };

  return (
    <div className="space-y-6">
      {/* Live In-Gym Counter + Search */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="panel-card flex items-center justify-between rounded-xl p-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              In the gym today
            </div>
            <div className="mt-1 font-display text-5xl font-bold tabular-nums-zar text-[#2dffa0]">
              {inGymCount}
            </div>
          </div>
          <Users className="h-9 w-9 text-[#2dffa0]" />
        </div>

        <div className="panel-card flex flex-col justify-center rounded-xl p-5 lg:col-span-2">
          <label htmlFor="checkin-search" className="text-xs font-semibold uppercase text-zinc-300">
            Search Member by Name or Phone
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-zinc-400" />
            <input
              id="checkin-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type name or phone number..."
              className="w-full rounded-xl border border-[#27272a] bg-[#09090b] py-3 pl-11 pr-4 text-base text-white placeholder:text-zinc-500 focus:border-[#ef4444] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {banner && (
        <div
          role={banner.type === "err" ? "alert" : "status"}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            banner.type === "ok"
              ? "border-[#2dffa0]/50 bg-[#2dffa0]/10 text-[#2dffa0]"
              : "border-[#ef4444]/50 bg-[#ef4444]/15 text-[#ef4444]"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "ok" ? (
              <CheckCircle2 className="h-5 w-5 shrink-0" />
            ) : (
              <ShieldX className="h-5 w-5 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          {banner.memberId && (
            <Link
              href={`/members/${banner.memberId}`}
              className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold text-white hover:bg-white/20"
            >
              Open Profile
            </Link>
          )}
        </div>
      )}

      {/* Big Tap Targets */}
      {filtered.length === 0 ? (
        <div className="panel-card rounded-xl p-8 text-center">
          <p className="text-base font-medium text-white">No matching members found.</p>
          <p className="mt-1 text-sm text-zinc-400">
            Clear your search or{" "}
            <Link href="/members/new" className="text-[#ef4444] underline">
              add a new member
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => (
            <div
              key={m.id}
              className="panel-card flex items-center justify-between gap-3 rounded-xl p-4"
            >
              <div className="min-w-0">
                <Link
                  href={`/members/${m.id}`}
                  className="truncate block font-display text-2xl font-bold uppercase text-white hover:text-[#ef4444]"
                >
                  {m.fullName}
                </Link>
                <div className="text-xs text-zinc-400">{m.phone}</div>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                      m.canEnterNow
                        ? "bg-[#2dffa0]/15 text-[#2dffa0]"
                        : "bg-[#ef4444]/20 text-[#ef4444]"
                    }`}
                  >
                    {m.paymentStatus}
                  </span>
                  <span className="text-xs text-zinc-400">{m.statusNote}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={busyId === m.id}
                onClick={() => handleCheckin(m)}
                className={`shrink-0 rounded-xl px-4 py-3 text-xs font-bold uppercase tracking-wider transition disabled:opacity-50 ${
                  m.canEnterNow
                    ? "btn-brand-gradient text-white"
                    : "border border-[#ef4444]/50 bg-[#ef4444]/10 text-[#ef4444] hover:bg-[#ef4444]/20"
                }`}
              >
                {busyId === m.id ? "..." : m.canEnterNow ? "Check In" : "Alert / Block"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}