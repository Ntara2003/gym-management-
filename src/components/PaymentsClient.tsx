// src/components/PaymentsClient.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Printer, PlusCircle } from "lucide-react";
import { recordPaymentAction } from "@/actions/billing";
import { formatZaDate, toJohannesburgDateString } from "@/lib/dates";
import { formatZar } from "@/lib/money";

export interface PaymentListRow {
  id: number;
  receiptNumber: string;
  paidAt: string;
  amountCents: number;
  method: "cash" | "card" | "eft";
  reference: string;
  memberId: number;
  memberName: string;
  receivedByName: string;
}

export interface SimpleMemberOption {
  id: number;
  fullName: string;
}

export function PaymentsClient({
  initialPayments,
  memberOptions,
}: {
  initialPayments: PaymentListRow[];
  memberOptions: SimpleMemberOption[];
}) {
  const [paymentsList, setPaymentsList] = useState<PaymentListRow[]>(initialPayments);
  const [memberFilter, setMemberFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState<"all" | "cash" | "card" | "eft">("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Quick payment form
  const [selectedMemberId, setSelectedMemberId] = useState<number>(memberOptions[0]?.id ?? 0);
  const [amountRands, setAmountRands] = useState("450");
  const [method, setMethod] = useState<"cash" | "card" | "eft">("cash");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = memberFilter.trim().toLowerCase();
    return paymentsList.filter((p) => {
      if (methodFilter !== "all" && p.method !== methodFilter) return false;
      if (q && !p.memberName.toLowerCase().includes(q) && !p.receiptNumber.toLowerCase().includes(q)) {
        return false;
      }
      const paidDay = toJohannesburgDateString(new Date(p.paidAt));
      if (fromDate && paidDay < fromDate) return false;
      if (toDate && paidDay > toDate) return false;
      return true;
    });
  }, [paymentsList, memberFilter, methodFilter, fromDate, toDate]);

  const filteredTotalCents = useMemo(
    () => filtered.reduce((acc, row) => acc + row.amountCents, 0),
    [filtered]
  );

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const parsedRands = Number.parseFloat(amountRands);
    if (!selectedMemberId || !Number.isFinite(parsedRands) || parsedRands <= 0) {
      setStatusMsg({ type: "err", text: "Choose a member and a valid ZAR amount." });
      return;
    }

    setSaving(true);
    const res = await recordPaymentAction({
      memberId: selectedMemberId,
      amountCents: Math.round(parsedRands * 100),
      method,
      reference,
    });
    setSaving(false);

    if (!res.ok) {
      setStatusMsg({ type: "err", text: res.error });
      return;
    }

    const memberName =
      memberOptions.find((m) => m.id === selectedMemberId)?.fullName ?? "Member";
    const newRow: PaymentListRow = {
      id: res.paymentId,
      receiptNumber: res.receiptNumber,
      paidAt: new Date().toISOString(),
      amountCents: Math.round(parsedRands * 100),
      method,
      reference,
      memberId: selectedMemberId,
      memberName,
      receivedByName: "Current User",
    };

    setPaymentsList((prev) => [newRow, ...prev]);
    setReference("");
    setStatusMsg({ type: "ok", text: `Payment recorded • Receipt ${res.receiptNumber}` });
  };

  return (
    <div className="space-y-6">
      {/* Record Manual Payment */}
      <form onSubmit={handleRecordPayment} className="panel-card rounded-xl p-5">
        <div className="mb-4 flex items-center gap-2">
          <PlusCircle className="h-5 w-5 text-[#ef4444]" />
          <h2 className="font-display text-2xl font-bold uppercase text-white">
            Record Manual Payment (ZAR)
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="pay-member" className="block text-xs font-semibold uppercase text-zinc-300">
              Member
            </label>
            <select
              id="pay-member"
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
            >
              {memberOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pay-amount" className="block text-xs font-semibold uppercase text-zinc-300">
              Amount (R)
            </label>
            <input
              id="pay-amount"
              type="number"
              min="1"
              step="1"
              required
              value={amountRands}
              onChange={(e) => setAmountRands(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm tabular-nums-zar text-white focus:border-[#ef4444] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="pay-method" className="block text-xs font-semibold uppercase text-zinc-300">
              Method
            </label>
            <select
              id="pay-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as "cash" | "card" | "eft")}
              className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
            >
              <option value="cash">Cash</option>
              <option value="card">Card machine</option>
              <option value="eft">EFT</option>
            </select>
          </div>

          <div>
            <label htmlFor="pay-ref" className="block text-xs font-semibold uppercase text-zinc-300">
              Reference (Optional)
            </label>
            <input
              id="pay-ref"
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="POP / slip ref"
              className="mt-1 w-full rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="btn-brand-gradient w-full rounded-lg px-4 py-2 text-sm font-bold uppercase tracking-wider text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Record Payment"}
            </button>
          </div>
        </div>

        {statusMsg && (
          <p
            role="status"
            className={`mt-3 text-xs font-medium ${
              statusMsg.type === "ok" ? "text-[#2dffa0]" : "text-[#ef4444]"
            }`}
          >
            {statusMsg.text}
          </p>
        )}
      </form>

      {/* Filter Bar */}
      <div className="panel-card grid grid-cols-1 gap-3 rounded-xl p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input
          type="search"
          aria-label="Filter by member or receipt"
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
          placeholder="Member or receipt #..."
          className="rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
        />

        <select
          aria-label="Filter by payment method"
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as "all" | "cash" | "card" | "eft")}
          className="rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
        >
          <option value="all">All methods</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="eft">EFT</option>
        </select>

        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
        />

        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm text-white focus:border-[#ef4444] focus:outline-none"
        />

        <div className="flex items-center justify-between rounded-lg border border-[#27272a] bg-[#09090b] px-3.5 py-2">
          <span className="text-xs uppercase text-zinc-400">Filtered Total</span>
          <span className="font-display text-xl font-bold tabular-nums-zar text-[#2dffa0]">
            {formatZar(filteredTotalCents)}
          </span>
        </div>
      </div>

      {/* Payments Table */}
      {filtered.length === 0 ? (
        <div className="panel-card rounded-xl p-8 text-center">
          <p className="text-base font-medium text-white">No payments match these filters.</p>
          <p className="mt-1 text-sm text-zinc-400">
            Adjust the date range, payment method, or member search above.
          </p>
        </div>
      ) : (
        <div className="panel-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#27272a] bg-[#09090b]/60 text-xs uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Receipt</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Print</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272a]/60">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-zinc-200">
                    {p.receiptNumber}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-300">
                    {formatZaDate(p.paidAt)}
                  </td>
                  <td className="px-4 py-3 font-medium text-white">
                    <Link href={`/members/${p.memberId}`} className="hover:text-[#ef4444] hover:underline">
                      {p.memberName}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 uppercase text-xs font-semibold text-zinc-300">
                    {p.method}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">{p.reference || "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums-zar text-[#2dffa0]">
                    {formatZar(p.amountCents)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Link
                      href={`/payments/${p.id}/receipt`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#27272a] bg-[#09090b] px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:border-[#ef4444] hover:text-white"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Receipt</span>
                    </Link>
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