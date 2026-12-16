"use server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { devices } from "@/db/schema";
import { processScanVerification } from "@/lib/access/adapter";
import { requireSessionUser } from "@/lib/auth";
const schema=z.object({biometricUserId:z.number().int().positive()});
export async function simulateScan(input:{biometricUserId:number}){await requireSessionUser();const parsed=schema.safeParse(input);if(!parsed.success)return {ok:false,error:"Enter a valid biometric ID."};const [device]=await db.select().from(devices).where(eq(devices.type,"simulator")).limit(1);if(!device)return {ok:false,error:"No simulator device. Run npm run db:seed."};return processScanVerification({deviceSerial:device.serialNumber,biometricUserId:parsed.data.biometricUserId,occurredAt:new Date().toISOString()});}
