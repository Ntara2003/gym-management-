"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { overrideLetInOnce } from "@/actions/access";
import { ScanPopupOverlay } from "@/components/ScanPopupOverlay";
import {
  Activity,
  BarChart3,
  CreditCard,
  Fingerprint,
  LayoutDashboard,
  LogOut,
  MonitorPlay,
  Package,
  Settings,
  UserCheck,
  Users,
  ShieldCheck,
} from "lucide-react";

export interface ShellUser {
  id: number;
  name: string;
  email: string;
  role: "owner" | "staff";
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, ownerOnly: false },
  { href: "/checkin", label: "Check-in", icon: UserCheck, ownerOnly: false },
  { href: "/members", label: "Members", icon: Users, ownerOnly: false },
  { href: "/plans", label: "Plans", icon: Package, ownerOnly: false },
  { href: "/payments", label: "Payments", icon: CreditCard, ownerOnly: false },
  { href: "/access", label: "Access Feed", icon: Activity, ownerOnly: false },
  { href: "/access/simulator", label: "Gate Simulator", icon: Fingerprint, ownerOnly: false },
  { href: "/gate-display", label: "Gate Kiosk", icon: MonitorPlay, ownerOnly: false },
  { href: "/reports", label: "Reports", icon: BarChart3, ownerOnly: true },
  { href: "/staff", label: "Staff", icon: ShieldCheck, ownerOnly: true },
  { href: "/settings", label: "Settings", icon: Settings, ownerOnly: true },
];

export function AppShell({
  user,
  onLogout,
  children,
}: {
  user: ShellUser;
  onLogout: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const visibleItems = NAV_ITEMS.filter((item) => !item.ownerOnly || user.role === "owner");

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Mobile / Tablet Top Nav */}
      <header className="lg:hidden sticky top-0 z-30 border-b border-[#27272a] bg-[#111113]/95 backdrop-blur">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/dashboard" className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]">
            <img src="/images.jpeg" alt="Body Tone Gym logo" className="h-8 w-8 rounded object-contain" />
            <span className="font-display text-xl font-bold tracking-wide uppercase text-white">
              Body Tone Gym
            </span>
          </Link>
          <form action={onLogout}>
            <button
              type="submit"
              aria-label="Log out"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272a] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-[#ef4444] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </form>
        </div>
        <nav
          aria-label="Mobile navigation"
          className="flex gap-1.5 overflow-x-auto px-3 pb-2.5 scrollbar-none"
        >
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444] ${
                  active
                    ? "btn-brand-gradient text-white"
                    : "bg-[#09090b]/70 text-zinc-300 border border-[#27272a]/70 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#27272a] lg:bg-[#111113]">
        <div className="flex items-center gap-3 border-b border-[#27272a] px-5 py-5">
          <img src="/images.jpeg" alt="Body Tone Gym logo" className="h-10 w-10 rounded-md object-contain" />
          <div>
            <div className="font-display text-2xl font-bold leading-none tracking-wide uppercase text-white">
              Body Tone
            </div>
            <div className="text-xs text-zinc-400">Est. 2024 • South Africa</div>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444] ${
                  active
                    ? "btn-brand-gradient text-white"
                    : "text-zinc-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#27272a] p-4">
          <div className="mb-3 rounded-lg bg-[#09090b]/80 p-3 border border-[#27272a]/80">
            <div className="text-sm font-semibold text-white truncate">{user.name}</div>
            <div className="text-xs text-zinc-400 truncate">{user.email}</div>
            <span className="mt-1.5 inline-block rounded bg-[#ef4444]/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#ef4444]">
              {user.role}
            </span>
          </div>
          <form action={onLogout}>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#27272a] bg-[#09090b] px-3 py-2 text-sm font-medium text-zinc-300 transition hover:border-[#ef4444] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      <ScanPopupOverlay mode="toast" onOverrideOnce={overrideLetInOnce} />
    </div>
  );
}
