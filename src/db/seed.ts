import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { devices, plans, settings, users } from "@/db/schema";

async function seed() {
  const now = new Date().toISOString();
  let [owner] = await db.select().from(users).limit(1);
  if (!owner) {
    const email = z.string().trim().email().max(254).parse(process.env.INITIAL_OWNER_EMAIL ?? "").toLowerCase();
    const password = process.env.INITIAL_OWNER_PASSWORD ?? "";
    if (password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
      throw new Error("Set INITIAL_OWNER_PASSWORD to 16–72 UTF-8 bytes before seeding.");
    }
    const [created] = await db.insert(users).values({name:"Body Tone Owner",email,passwordHash:await bcrypt.hash(password,12),role:"owner",active:true,createdAt:now}).returning();
    owner = created;
  }
  const planRows = await db.select().from(plans);
  const planDefs = [
    { name: "Monthly", priceCents: 45000, durationDays: 30 },
    { name: "Quarterly", priceCents: 120000, durationDays: 90 },
    { name: "Annual", priceCents: 420000, durationDays: 365 },
    { name: "Student", priceCents: 30000, durationDays: 30 },
    { name: "Adult", priceCents: 35000, durationDays: 30 },
    { name: "Day Pass", priceCents: 5000, durationDays: 1 },
  ];
  for (const p of planDefs) {
    const existingPlan = planRows.find((row) => row.name === p.name);
    const values = { ...p, description: `${p.durationDays} days`, active: true };
    if (existingPlan) await db.update(plans).set(values).where(eq(plans.id, existingPlan.id));
    else await db.insert(plans).values(values);
  }
  const [sim] = await db.select().from(devices).limit(1);
  if (!sim) await db.insert(devices).values({name:"Reception Simulator",serialNumber:"SIM-0001",type:"simulator",location:"Reception",secretHash:crypto.createHash("sha256").update(crypto.randomBytes(32)).digest("hex"),active:true});
  const existingSettings=await db.select().from(settings); if(!existingSettings.some(s=>s.key==="graceDays")) await db.insert(settings).values({key:"graceDays",value:"0"});
  console.log("Database seeded.");
}
seed().catch((e)=>{console.error(e);process.exit(1)});
