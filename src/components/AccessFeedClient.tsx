// src/components/AccessFeedClient.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RefreshCw, Search } from "lucide-react";
import { formatZaDate, toJohannesburgDateString } from "@/lib/dates";

export interface AccessFeedRow {
  id: number;
  occurredAt: string;
  result: "allowed" | "denied";
  reason: string;
  paymentStatusAtScan: string;
  biometricUserId: number | null;
  overrideReason: string | null;
  memberId: number | null;
  memberName: string | null;
  hasPhoto: boolean;
  deviceName: string;
  overrideByName: string | null;
}

export function AccessFeedClient({
  initialEvents,
  defaultDate,
  onOverrideOnce,
}: {
  initialEvents: AccessFeedRow[];
  defaultDate: string;
  onOverrideOnce: (eventId: number, reason: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [events, setEvents] = useState<AccessFeedRow[]>(initialEvents);
  const [dateFilter, setDateFilter] = useState<string>(defaultDate);
  const [allDates, setAllDates] = useState<boolean>(false);
  const [resultFilter, setResultFilter] = useState<"all" | "allowed" | "denied">("all");
  const [memberQuery, setMemberQuery] = useState<string>("");
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [activeOverrideId, setActiveOverrideId] = useState<number | null>(null);
  const [reasonText, setReasonText] = useState<string>("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const reloadFeed = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/access/recent", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          events?: Array<{
            eventId: number;
            occurredAt: string;
            result: "allowed" | "denied";
            reason: string;
            paymentStatus: string;
            biometricUserId: number | null;
            overrideReason?: string | null;
            overrideByName?: string | null;
            memberId: number | null;
            fullName: string | null;
            hasPhoto: boolean;
            deviceName: string;
          }>;
        };
        if (data.events) {
          setEvents(
            data.events.map((item) => ({
              id: item.eventId,
              occurredAt: item.occurredAt,
              result: item.result,
              reason: item.reason,
              paymentStatusAtScan: item.paymentStatus,
              biometricUserId: item.biometricUserId,
              overrideReason: item.overrideReason ?? null,
              overrideByName: item.overrideByName ?? null,
              memberId: item.memberId,
              memberName: item.fullName,
              hasPhoto: item.hasPhoto,
              deviceName: item.deviceName,
            }))
          );
        }
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      reloadFeed();
    }, 5000);
    return () => clearInterval(timer);
  }, [reloadFeed]);

  const filteredEvents = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (resultFilter !== "all" && ev.result !== resultFilter) return false;
      if (!allDates && dateFilter) {
        const evDate = toJohannesburgDateString(new Date(ev.occurredAt));
        if (evDate !== dateFilter) return false;
      }
      if (q) {
        const nameMatch = (ev.memberName ?? "unknown").toLowerCase().includes(q);
        const bioMatch = String(ev.biometricUserId ?? "").includes(q);
        if (!nameMatch && !bioMatch) return false;
      }
      return true;
    });
  }, [events, resultFilter, allDates, dateFilter, memberQuery]);

  const submitOverride = async (eventId: number) => {
    if (reasonText.trim().length < 3) {
      setActionMsg("Enter a reason of at least 3 characters.");
      return;
    }
    const res = await onOverrideOnce(eventId, reasonText.trim());
    if (!res.ok) {
      setActionMsg(res.error ?? "Override failed.");
      return;
    }
    setActiveOverrideId(null);
    setReasonText("");
    setActionMsg("One-time entry logged.");
    await reloadFeed();
  };

  return (
    <div className="space-y-4">
      <div className="panel-card grid grid-cols-1 gap-3 rounded-xl p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="relative block">
          <span className="sr-only">Filter by member name or biometric ID</span>
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
          <input
            type="search"
            value={memberQuery}
            onChange={(e) => setMemberQuery(e.target.value)}
            placeholder="Member name or ID..."
            className="w-full rounded-lg border border-[#27272a] bg-[#09090b] py-2 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#ef4444] focus:outline-none"
          />
        </label>

        <select
          aria-label="Filter by result"
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value as "all" | "allowed" | "denied")}
          className="rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
        >
          <option value="all">All results</option>
          <option value="allowed">Allowed only</option>
          <option value="denied">Denied only</option>
        </select>

        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="Filter by date"
            disabled={allDates}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white disabled:opacity-40 focus:border-[#ef4444] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setAllDates((v) => !v)}
            className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold ${
              allDates
                ? "border-[#ef4444] bg-[#ef4444]/20 text-white"
                : "border-[#27272a] bg-[#09090b] text-zinc-300"
            }`}
          >
            {allDates ? "All dates" : "By date"}
          </button>
        </div>

        <button
          type="button"
          onClick={reloadFeed}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm font-medium text-zinc-200 hover:border-[#ef4444] hover:text-white"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          <span>Refresh now</span>
        </button>
      </div>

      {actionMsg && (
        <div className="rounded-lg border border-[#27272a] bg-[#111113] px-4 py-2.5 text-sm text-[#ffc233]">
          {actionMsg}
        </div>
      )}

      {filteredEvents.length === 0 ? (
        <div className="panel-card rounded-xl p-8 text-center">
          <p className="text-base font-medium text-white">No access events match these filters.</p>
          <p className="mt-1 text-sm text-zinc-400">
            Test a scan on the{" "}
            <Link href="/access/simulator" className="text-[#ef4444] underline">
              Gate Simulator
            </Link>{" "}
            or clear the date/result filters.
          </p>
        </div>
      ) : (
        <div className="panel-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#27272a] bg-[#09090b]/60 text-xs uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Device</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272a]/60">
              {filteredEvents.map((ev) => (
                <tr key={ev.id} className="hover:bg-white/[0.02]">
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-300">
                    {formatZaDate(ev.occurredAt)}
                  </td>
                  <td className="px-4 py-3 font-medium text-white">
                    {ev.memberId && ev.memberName ? (
                      <Link href={`/members/${ev.memberId}`} className="hover:text-[#ef4444] underline-offset-2 hover:underline">
                        {ev.memberName}
                      </Link>
                    ) : (
                      <span className="text-zinc-400">
                        Unknown (ID #{ev.biometricUserId ?? "?"})
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-300">{ev.deviceName}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="rounded bg-white/10 px-2 py-0.5 text-xs font-semibold text-zinc-200">
                      {ev.paymentStatusAtScan}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                        ev.result === "allowed"
                          ? "bg-[#2dffa0]/15 text-[#2dffa0]"
                          : "bg-[#ef4444]/20 text-[#ef4444]"
                      }`}
                    >
                      {ev.result}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">
                    {ev.overrideReason ? `Override: ${ev.overrideReason}` : ev.reason}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {ev.result === "denied" && ev.memberId ? (
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/members/${ev.memberId}?renew=1`}
                          className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                        >
                          Renew now
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveOverrideId(activeOverrideId === ev.id ? null : ev.id);
                            setReasonText("");
                          }}
                          className="rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:border-[#ef4444]"
                        >
                          Let in once
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-zinc-500">—</span>
                    )}

                    {activeOverrideId === ev.id && (
                      <div className="mt-2 flex items-center justify-end gap-1.5">
                        <input
                          type="text"
                          value={reasonText}
                          onChange={(e) => setReasonText(e.target.value)}
                          placeholder="Override reason..."
                          className="rounded border border-[#27272a] bg-[#09090b] px-2 py-1 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => submitOverride(ev.id)}
                          className="btn-brand-gradient rounded px-2.5 py-1 text-xs font-bold text-white"
                        >
                          Save
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}