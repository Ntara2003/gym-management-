import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { resolvePrivatePath } from "@/lib/private-path";

const dbPath = resolvePrivatePath(process.env.DATABASE_PATH, "data/gym.db");
process.umask(0o077);
fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
const sqlite = new Database(dbPath);
fs.chmodSync(dbPath, 0o600);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export { sqlite };
