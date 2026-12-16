import { eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { DisplayTokenControl } from "@/components/DisplayTokenControl";
import { db } from "@/db";
import { devices, settings } from "@/db/schema";
import { logoutAction, requireOwnerUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function SettingsPage(){const user=await requireOwnerUser();const [values,deviceRows]=await Promise.all([db.select().from(settings),db.select().from(devices)]);const map=new Map(values.map(x=>[x.key,x.value]));return <AppShell user={user} onLogout={logoutAction}><div className="mx-auto max-w-4xl space-y-6"><div><p className="text-sm uppercase tracking-widest text-[#dc2626]">Owner controls</p><h1 className="font-display text-4xl font-bold">Settings</h1></div><DisplayTokenControl graceDays={Number(map.get("graceDays")??0)} hasToken={Boolean(map.get("displayTokenHash"))}/><section className="panel-card rounded-2xl p-5"><h2 className="font-display text-2xl font-bold">Devices</h2>{deviceRows.map(d=><div key={d.id} className="mt-3 flex justify-between border-t border-white/5 pt-3"><div><b>{d.name}</b><p className="text-sm text-zinc-400">{d.serialNumber} · {d.location} · {d.type}</p></div><span className={d.active?"text-emerald-300":"text-red-300"}>{d.active?"Active":"Inactive"}</span></div>)}{deviceRows.length===0&&<p className="mt-2 text-zinc-400">Run seed to create the local simulator device.</p>}</section></div></AppShell>}
