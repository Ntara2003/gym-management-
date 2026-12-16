import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";

export const SESSION_COOKIE_NAME = "btg_session";

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: "owner" | "staff";
}

function getSessionSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  const secretSchema = z.string().min(32).refine((value) => !value.startsWith("replace-with"));
  if (process.env.NODE_ENV === "production" && (!secret || !secretSchema.safeParse(secret).success)) {
    throw new Error("SESSION_SECRET must be set to at least 32 random characters in production.");
  }
  if (secret && !secretSchema.safeParse(secret).success) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  const key = secret ?? "local-development-only-secret-change-before-deployment";
  return new TextEncoder().encode(key);
}

export function validateSessionSecret(): void {
  if (process.env.NODE_ENV === "production") getSessionSecretKey();
}

export async function signSessionToken(payload: SessionUser): Promise<string> {
  return new SignJWT({
    sub: String(payload.id),
    name: payload.name,
    email: payload.email,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSessionSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSessionSecretKey(), { algorithms: ["HS256"] });
    const id = Number.parseInt(String(payload.sub ?? ""), 10);
    const role = payload.role === "owner" || payload.role === "staff" ? payload.role : null;
    const name = typeof payload.name === "string" ? payload.name : "";
    const email = typeof payload.email === "string" ? payload.email : "";
    if (!Number.isInteger(id) || id <= 0 || !role || !email) {
      return null;
    }
    return { id, name, email, role };
  } catch {
    return null;
  }
}
