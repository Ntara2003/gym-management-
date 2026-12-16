import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, sqlite } from "@/db";
import { users } from "@/db/schema";

function readHidden(prompt: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY || !input.setRawMode) {
    throw new Error("Run this command in an interactive terminal.");
  }

  process.stdout.write(prompt);
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener("data", onData);
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      if (text === "\u0003") return finish(new Error("Cancelled."));
      if (text === "\r" || text === "\n") return finish();
      if (text === "\u007f" || text === "\b") value = value.slice(0, -1);
      else if (!/[\u0000-\u001f\u007f]/.test(text)) value += text;
    };
    input.on("data", onData);
  });
}

async function main() {
  const email = (process.argv[2] ?? "owner@bodytone.co.za").trim().toLowerCase();
  const password = await readHidden("New owner password (16–72 UTF-8 bytes): ");
  const confirmation = await readHidden("Confirm new password: ");
  if (password.length < 16 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password must be at least 16 characters and at most 72 UTF-8 bytes.");
  }
  if (password !== confirmation) throw new Error("Passwords do not match.");

  const [owner] = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!owner || owner.role !== "owner") throw new Error("No owner account found for that email.");

  const passwordHash = await bcrypt.hash(password, 12);
  await db.update(users).set({ passwordHash }).where(eq(users.id, owner.id));
  console.log("Owner password updated.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Password update failed.");
    process.exitCode = 1;
  })
  .finally(() => sqlite.close());
