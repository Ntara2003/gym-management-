import { resolvePrivatePath } from "@/lib/private-path";
import { validateSessionSecret } from "@/lib/session";

export function validateProductionEnvironment(): void {
  if (process.env.NODE_ENV !== "production") return;
  validateSessionSecret();
  resolvePrivatePath(process.env.DATABASE_PATH, "data/gym.db");
  resolvePrivatePath(process.env.PHOTOS_PATH, "data/photos");
}
