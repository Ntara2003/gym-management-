import { asc } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { logoutAction, requireSessionUser } from "@/lib/auth";
import { formatZar } from "@/lib/money";
export const dynamic="force-dynamic";
export default async function PlansPage(){const user=await requireSessionUser();const rows=await db.select().from(plans).orderBy(asc(plans.durationDays));return <AppShell user={user} onLogout={logoutAction}><div className="mx-auto max-w-5xl"><p className="text-sm uppercase tracking-widest text-[#dc2626]">Membership products</p><h1 className="mb-6 font-display text-4xl font-bold">Plans</h1><div className="grid gap-4 md:grid-cols-3">{rows.map(p=><article key={p.id} className="panel-card rounded-2xl p-6"><div className="text-sm text-zinc-400">{p.durationDays} days</div><h2 className="mt-2 font-display text-3xl font-bold">{p.name}</h2><p className="mt-4 text-2xl font-semibold text-[#dc2626]">{formatZar(p.priceCents)}</p><p className="mt-2 text-sm text-zinc-400">{p.description||"Gym access membership"}</p><span className="mt-5 inline-block rounded-full bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">{p.active?"Available":"Inactive"}</span></article>)}</div>{rows.length===0&&<p className="text-zinc-400">No plans found. Run database seed to add Monthly, Quarterly and Annual plans.</p>}</div></AppShell>}
