import path from "node:path";
import { z } from "zod";

/** Resolve private application data paths and reject anything served by Next's public directory. */
export function resolvePrivatePath(value: string | undefined, fallback: string): string {
  const configuredPath = z.string().trim().min(1).parse(value || fallback);
  const resolved = path.resolve(configuredPath);
  const publicDir = path.resolve(process.cwd(), "public");
  if (resolved === publicDir || resolved.startsWith(`${publicDir}${path.sep}`)) {
    throw new Error("Private application data must not be stored under the public directory.");
  }
  return resolved;
}
