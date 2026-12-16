"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Radio,
  ShieldAlert,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ScanPopupPayload } from "@/lib/access/bus";
import { formatZaDate } from "@/lib/dates";
import { formatZar } from "@/lib/money";

const MUTE_STORAGE_KEY = "btg_gate_sound_muted";
const MAX_QUEUED_SCANS = 3;

function playTone(kind: "allowed" | "denied", muted: boolean) {
  if (muted || typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === "allowed") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
    } else {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(175, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (kind === "allowed" ? 0.28 : 0.35));
  } catch {
    // Ignore audio context autoplay blocks until user gesture
  }
}

export function ScanPopupOverlay({
  mode,
  displayToken,
  initialInGymCount = 0,
  allowedDurationSec = 6,
  deniedDurationSec = 10,
  defaultSoundEnabled = true,
  onOverrideOnce,
}: {
  mode: "kiosk" | "toast";
  displayToken?: string;
  initialInGymCount?: number;
  allowedDurationSec?: number;
  deniedDurationSec?: number;
  defaultSoundEnabled?: boolean;
  onOverrideOnce?: (eventId: number, reason: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [queue, setQueue] = useState<ScanPopupPayload[]>([]);
  const [activeScan, setActiveScan] = useState<ScanPopupPayload | null>(null);
  const [progressPct, setProgressPct] = useState(100);
  const [connectionState, setConnectionState] = useState<"Live" | "Reconnecting">("Live");
  const [inGymCount, setInGymCount] = useState(initialInGymCount);
  const [clockNow, setClockNow] = useState<Date | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => {
    if (typeof window === "undefined") return !defaultSoundEnabled;
    const saved = window.localStorage.getItem(MUTE_STORAGE_KEY);
    if (saved !== null) return saved === "true";
    return !defaultSoundEnabled;
  });

  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [overrideBusy, setOverrideBusy] = useState(false);

  const seenEventIdsRef = useRef<Set<number>>(new Set());
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    setClockNow(new Date());
    const timer = setInterval(() => setClockNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(MUTE_STORAGE_KEY, String(next));
      }
      return next;
    });
  };

  const enqueueScan = useCallback((item: ScanPopupPayload) => {
    if (seenEventIdsRef.current.has(item.eventId)) return;
    seenEventIdsRef.current.add(item.eventId);
    if (seenEventIdsRef.current.size > 500) {
      const first = seenEventIdsRef.current.values().next().value;
      if (first !== undefined) seenEventIdsRef.current.delete(first);
    }

    setInGymCount(item.inGymTodayCount);
    setActiveScan((current) => {
      if (!current) {
        return item;
      }
      setQueue((prev) => {
        if (prev.length >= MAX_QUEUED_SCANS) {
          // Drop oldest waiting scan so queue stays at most 3
          return [...prev.slice(1), item];
        }
        return [...prev, item];
      });
      return current;
    });
  }, []);

  // Promote next queued scan when active closes
  const dismissActive = useCallback(() => {
    setOverrideOpen(false);
    setOverrideReason("");
    setOverrideError(null);
    setQueue((prev) => {
      const [next, ...rest] = prev;
      setActiveScan(next ?? null);
      return rest;
    });
  }, []);

  // Sound + countdown timer for active scan
  useEffect(() => {
    if (!activeScan) {
      setProgressPct(100);
      return;
    }

    playTone(activeScan.result, muted);

    const durationMs =
      (activeScan.result === "allowed" ? allowedDurationSec : deniedDurationSec) * 1000;
    const startedAt = Date.now();
    setProgressPct(100);

    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, durationMs - elapsed);
      setProgressPct((remaining / durationMs) * 100);
      if (remaining <= 0) {
        clearInterval(interval);
        dismissActive();
      }
    }, 50);

    return () => clearInterval(interval);
  }, [activeScan, allowedDurationSec, deniedDurationSec, dismissActive, muted]);

  // SSE stream with automatic reconnect + 2s fallback poll when disconnected
  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
    let closed = false;

    const streamUrl = displayToken
      ? `/api/access/stream?token=${encodeURIComponent(displayToken)}`
      : "/api/access/stream";

    const pollRecent = async () => {
      try {
        const res = await fetch(displayToken ? `/api/access/recent?token=${encodeURIComponent(displayToken)}` : "/api/access/recent", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { events?: ScanPopupPayload[]; inGymTodayCount?: number };
        if (typeof data.inGymTodayCount === "number") {
          setInGymCount(data.inGymTodayCount);
        }
        for (const ev of [...(data.events ?? [])].reverse()) {
          enqueueScan(ev);
        }
      } catch {
        // Keep polling
      }
    };

    const startFallbackPoll = () => {
      if (fallbackPollTimer) return;
      fallbackPollTimer = setInterval(pollRecent, 2000);
    };

    const stopFallbackPoll = () => {
      if (fallbackPollTimer) {
        clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
      }
    };

    const connect = () => {
      if (closed) return;
      es = new EventSource(streamUrl);

      es.addEventListener("connected", () => {
        setConnectionState("Live");
        stopFallbackPoll();
      });

      es.addEventListener("scan", (evt) => {
        setConnectionState("Live");
        stopFallbackPoll();
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as ScanPopupPayload;
          enqueueScan(parsed);
        } catch {
          // Malformed event
        }
      });

      es.onerror = () => {
        setConnectionState("Reconnecting");
        es?.close();
        startFallbackPoll();
        if (!closed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 2500);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      es?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      stopFallbackPoll();
    };
  }, [displayToken, enqueueScan]);

  // Keep screen awake on kiosk display
  useEffect(() => {
    if (mode !== "kiosk") return;
    let cancelled = false;
    async function requestWakeLock() {
      try {
        if ("wakeLock" in navigator && !cancelled) {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Unsupported or blocked by browser
      }
    }
    requestWakeLock();
    const handleVisChange = () => {
      if (document.visibilityState === "visible") requestWakeLock();
    };
    document.addEventListener("visibilitychange", handleVisChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisChange);
      wakeLockRef.current?.release().catch(() => {});
    };
  }, [mode]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeScan || !onOverrideOnce) return;
    if (overrideReason.trim().length < 3) {
      setOverrideError("Enter a short reason (at least 3 characters).");
      return;
    }
    setOverrideBusy(true);
    setOverrideError(null);
    const res = await onOverrideOnce(activeScan.eventId, overrideReason.trim());
    setOverrideBusy(false);
    if (!res.ok) {
      setOverrideError(res.error ?? "Could not record override.");
      return;
    }
    dismissActive();
  };

  if (mode === "toast") {
    if (!activeScan) return null;
    const isAllowed = activeScan.result === "allowed";
    return (
      <div
        role="status"
        aria-live="assertive"
        onClick={dismissActive}
        className={`fixed bottom-4 right-4 z-50 w-full max-w-md cursor-pointer rounded-2xl border-2 p-4 shadow-2xl transition motion-reduce:transition-none ${
          isAllowed
            ? "border-[#2dffa0] bg-[#091c14]/95 text-white"
            : "border-[#ef4444] bg-[#21070d]/95 text-white"
        }`}
      >
        <div className="flex items-start gap-3">
          {activeScan.photoUrl ? (
            <img
              src={displayToken ? `${activeScan.photoUrl}${activeScan.photoUrl?.includes("?") ? "&" : "?"}token=${encodeURIComponent(displayToken)}` : activeScan.photoUrl}
              alt={activeScan.fullName ?? "Member"}
              className="h-16 w-16 shrink-0 rounded-xl object-cover border border-white/20"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white/10 font-display text-2xl font-bold">
              {activeScan.initials}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-xs font-bold uppercase tracking-wider ${
                  isAllowed ? "text-[#2dffa0]" : "text-[#ef4444]"
                }`}
              >
                {isAllowed ? "ACCESS GRANTED" : "ACCESS DENIED"}
              </span>
              <button
                type="button"
                aria-label="Dismiss scan notification"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissActive();
                }}
                className="rounded p-1 text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="truncate font-display text-2xl font-bold uppercase text-white">
              {activeScan.fullName ?? "Unknown Fingerprint"}
            </div>
            <div className="text-xs text-zinc-200">{activeScan.reasonMessage}</div>

            {!isAllowed && activeScan.memberId && (
              <div
                className="mt-3 flex flex-wrap gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <Link
                  href={`/members/${activeScan.memberId}?renew=1`}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                >
                  Renew now
                </Link>
                {onOverrideOnce && (
                  <button
                    type="button"
                    onClick={() => setOverrideOpen((v) => !v)}
                    className="rounded-lg border border-white/30 bg-black/40 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/60"
                  >
                    Let in once
                  </button>
                )}
              </div>
            )}

            {overrideOpen && !isAllowed && (
              <form
                onSubmit={handleOverrideSubmit}
                onClick={(e) => e.stopPropagation()}
                className="mt-2.5 space-y-2 rounded-lg bg-black/50 p-2.5"
              >
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Reason for one-time entry..."
                  className="w-full rounded border border-white/20 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                />
                {overrideError && <p className="text-xs text-[#ffc233]">{overrideError}</p>}
                <button
                  type="submit"
                  disabled={overrideBusy}
                  className="rounded bg-[#ef4444] px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
                >
                  {overrideBusy ? "Saving..." : "Confirm let in once"}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className={`h-full transition-none ${isAllowed ? "bg-[#2dffa0]" : "bg-[#ef4444]"}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    );
  }

  // Kiosk mode (/gate-display)
  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-[#09090b] text-white select-none">
      {/* Top Kiosk Bar */}
      <div className="flex items-center justify-between border-b border-[#27272a] bg-[#111113]/90 px-6 py-4">
        <div className="flex items-center gap-3">
          <img src="/images.jpeg" alt="Body Tone Gym" className="h-10 w-10 rounded object-contain" />
          <span className="font-display text-2xl font-bold uppercase tracking-wide">
            Body Tone Gym — Gate Display
          </span>
          {queue.length > 0 && (
            <span className="rounded-full bg-[#ef4444]/20 px-3 py-0.5 text-sm font-semibold text-[#ef4444]">
              +{queue.length} queued
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#27272a] bg-[#09090b] px-3.5 py-1.5 text-sm font-medium">
            <Radio
              className={`h-4 w-4 ${
                connectionState === "Live" ? "text-[#2dffa0]" : "text-[#ffc233]"
              }`}
            />
            <span>{connectionState}</span>
          </span>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute scan sound" : "Mute scan sound"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#09090b] px-3.5 py-2 text-sm font-medium hover:border-[#ef4444]"
          >
            {muted ? <VolumeX className="h-4 w-4 text-zinc-400" /> : <Volume2 className="h-4 w-4 text-[#2dffa0]" />}
            <span>{muted ? "Muted" : "Sound On"}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] bg-[#09090b] px-3.5 py-2 text-sm font-medium hover:border-[#ef4444]"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
          </button>
        </div>
      </div>

      {/* Main Kiosk Body */}
      {!activeScan ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <img
            src="/images.jpeg"
            alt="Body Tone Gym logo"
            className="mb-6 h-28 w-28 rounded-2xl object-contain"
          />
          <h1 className="font-display text-6xl sm:text-7xl font-bold uppercase tracking-wider text-white">
            Body Tone Gym
          </h1>
          <p className="mt-2 text-lg text-zinc-400">Place your finger on the scanner at the gate</p>
          <p className="mt-2 font-display text-3xl font-semibold text-white">{clockNow ? new Intl.DateTimeFormat("en-ZA", { timeZone: "Africa/Johannesburg", dateStyle: "full", timeStyle: "medium" }).format(clockNow) : "Loading clock…"}</p>

          <div className="mt-10 rounded-2xl border border-[#27272a] bg-[#111113] px-10 py-6">
            <div className="text-sm font-semibold uppercase tracking-widest text-zinc-400">
              In the gym today
            </div>
            <div className="mt-1 font-display text-7xl font-bold tabular-nums-zar text-[#2dffa0]">
              {inGymCount}
            </div>
          </div>
        </div>
      ) : (
        <div
          role="dialog"
          aria-live="assertive"
          onClick={dismissActive}
          className={`flex flex-1 cursor-pointer flex-col justify-between ${
            activeScan.result === "allowed" ? "bg-[#071c13]" : "bg-[#21060c]"
          }`}
        >
          {/* Huge Colour Banner */}
          <div
            className={`flex items-center justify-center gap-4 px-6 py-6 text-center ${
              activeScan.result === "allowed"
                ? "bg-[#2dffa0] text-zinc-950"
                : "bg-[#ef4444] text-white"
            }`}
          >
            {activeScan.result === "allowed" ? (
              <CheckCircle2 className="h-12 w-12 shrink-0" />
            ) : (
              <ShieldAlert className="h-12 w-12 shrink-0" />
            )}
            <span className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-wider">
              {activeScan.result === "allowed" ? "WELCOME / ACCESS GRANTED" : "ACCESS DENIED"}
            </span>
          </div>

          {/* Centred Member Card (Strictly POPIA-safe: photo, name, payment status & plan/expiry/reason) */}
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
            {activeScan.photoUrl ? (
              <img
                src={displayToken ? `${activeScan.photoUrl}${activeScan.photoUrl?.includes("?") ? "&" : "?"}token=${encodeURIComponent(displayToken)}` : activeScan.photoUrl}
                alt={activeScan.fullName ?? "Member photo"}
                className="h-52 w-52 sm:h-60 sm:w-60 rounded-3xl object-cover border-4 border-white/30 shadow-2xl"
              />
            ) : (
              <div className="flex flex-col items-center">
                <div className="flex h-52 w-52 sm:h-60 sm:w-60 items-center justify-center rounded-3xl border-4 border-white/20 bg-white/10 font-display text-7xl font-bold">
                  {activeScan.initials}
                </div>
                {activeScan.fullName && (
                  <span className="mt-2 text-sm text-zinc-300">No photo on file</span>
                )}
              </div>
            )}

            <h2 className="mt-6 font-display text-6xl sm:text-7xl font-bold uppercase tracking-tight text-white">
              {activeScan.fullName ?? "Fingerprint not recognised"}
            </h2>

            {/* Payment Status Badge */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              {activeScan.paymentStatus === "PAID" && (
                <span className="rounded-full bg-[#2dffa0]/20 border border-[#2dffa0] px-5 py-1.5 font-display text-2xl font-bold uppercase text-[#2dffa0]">
                  PAID
                </span>
              )}
              {activeScan.paymentStatus === "EXPIRING" && (
                <span className="rounded-full bg-[#ffc233]/20 border border-[#ffc233] px-5 py-1.5 font-display text-2xl font-bold uppercase text-[#ffc233]">
                  EXPIRING ({activeScan.daysLeft ?? 0} {activeScan.daysLeft === 1 ? "day" : "days"} left)
                </span>
              )}
              {activeScan.paymentStatus === "OVERDUE" && (
                <span className="rounded-full bg-[#ef4444]/25 border border-[#ef4444] px-5 py-1.5 font-display text-2xl font-bold uppercase text-[#ef4444]">
                  OVERDUE
                  {activeScan.daysLeft !== null && activeScan.daysLeft < 0
                    ? ` (Expired ${Math.abs(activeScan.daysLeft)} ${
                        Math.abs(activeScan.daysLeft) === 1 ? "day" : "days"
                      } ago)`
                    : ""}
                </span>
              )}
              {(activeScan.paymentStatus === "FROZEN" ||
                activeScan.paymentStatus === "CANCELLED" ||
                activeScan.paymentStatus === "UNKNOWN") && (
                <span className="rounded-full bg-white/10 border border-white/30 px-5 py-1.5 font-display text-2xl font-bold uppercase text-white">
                  {activeScan.paymentStatus}
                </span>
              )}
            </div>

            {/* Plan, Valid Until & Overdue Amount */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-6 text-xl text-zinc-200">
              {activeScan.planName && (
                <span>
                  Plan: <strong className="text-white">{activeScan.planName}</strong>
                </span>
              )}
              {activeScan.validUntil && (
                <span>
                  Valid until: <strong className="text-white">{formatZaDate(activeScan.validUntil)}</strong>
                </span>
              )}
              {activeScan.result === "denied" && activeScan.amountDueCents > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#ef4444]/20 px-3 py-1 font-bold tabular-nums-zar text-[#ffc233]">
                  <AlertTriangle className="h-5 w-5" />
                  Due: {formatZar(activeScan.amountDueCents)}
                </span>
              )}
            </div>

            <p className="mt-4 max-w-3xl text-2xl font-medium text-white">
              {activeScan.reasonMessage}
            </p>
            <p className="mt-2 text-sm text-zinc-400">
              Scan time: {formatZaDate(activeScan.occurredAt)} • Tap screen to dismiss
            </p>
          </div>

          {/* Countdown Progress Bar */}
          <div className="h-3 w-full bg-black/40">
            <div
              className={`h-full transition-none ${
                activeScan.result === "allowed" ? "bg-[#2dffa0]" : "bg-[#ef4444]"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}