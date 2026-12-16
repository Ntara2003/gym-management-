import { asc } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { SimulatorClient } from "@/components/SimulatorClient";
import { db } from "@/db";
import { members } from "@/db/schema";
import { logoutAction, requireSessionUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function SimulatorPage(){const user=await requireSessionUser();const rows=await db.select({id:members.id,name:members.fullName,biometricUserId:members.biometricUserId}).from(members).orderBy(asc(members.fullName));return <AppShell user={user} onLogout={logoutAction}><div className="mx-auto max-w-xl"><p className="text-sm uppercase tracking-widest text-[#dc2626]">Hardware demo</p><h1 className="mb-2 font-display text-4xl font-bold">Gate simulator</h1><p className="mb-6 text-zinc-400">Runs the same access rule and event pipeline as the gate adapter.</p><SimulatorClient members={rows}/><p className="mt-4 text-xs text-zinc-500">Keep <a className="text-[#dc2626]" href="/gate-display">Gate Kiosk</a> open to see live scan popups.</p></div></AppShell>}
