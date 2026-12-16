import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, sqlite } from "@/db";
import { devices } from "@/db/schema";

const argsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  serial: z.string().trim().min(3).max(100).regex(/^[A-Za-z0-9_-]+$/),
  location: z.string().trim().min(2).max(120).default("Main entrance"),
});

async function main() {
  const parsed = argsSchema.safeParse({
    name: process.argv[2],
    serial: process.argv[3],
    location: process.argv[4] ?? "Main entrance",
  });
  if (!parsed.success) {
    throw new Error('Usage: npm run db:provision-gate -- "Device name" SERIAL ["Location"]');
  }

  const [existing] = await db
    .select({ id: devices.id })
    .from(devices)
    .where(eq(devices.serialNumber, parsed.data.serial))
    .limit(1);
  if (existing) throw new Error("A device with that serial already exists; no secret was changed.");

  const secret = crypto.randomBytes(32).toString("base64url");
  const secretHash = crypto.createHash("sha256").update(secret).digest("hex");
  await db.insert(devices).values({
    name: parsed.data.name,
    serialNumber: parsed.data.serial,
    type: "zkteco",
    location: parsed.data.location,
    secretHash,
    active: true,
  });

  console.log(JSON.stringify({ serial: parsed.data.serial, secret }, null, 2));
  console.log("Save the secret in the Pi's protected environment file. It will not be shown again.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Device provisioning failed.");
    process.exitCode = 1;
  })
  .finally(() => sqlite.close());
