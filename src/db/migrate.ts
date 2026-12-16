import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db } from "@/db";
migrate(db, { migrationsFolder: "./src/db/migrations" });
console.log("Drizzle migrations applied.");
