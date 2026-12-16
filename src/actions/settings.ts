"use server";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { requireOwnerUser } from "@/lib/auth";
export async function generateDisplayToken(){await requireOwnerUser();const token=crypto.randomBytes(32).toString("base64url");const hash=crypto.createHash("sha256").update(token).digest("hex");await db.insert(settings).values({key:"displayTokenHash",value:hash}).onConflictDoUpdate({target:settings.key,set:{value:hash}});revalidatePath("/settings");return {token,url:`/gate-display?token=${token}`};}
export async function saveGraceDays(value:number){await requireOwnerUser();if(!Number.isInteger(value)||value<0||value>30)return {ok:false as const,error:"Grace days must be between 0 and 30."};await db.insert(settings).values({key:"graceDays",value:String(value)}).onConflictDoUpdate({target:settings.key,set:{value:String(value)}});revalidatePath("/settings");return {ok:true as const};}
