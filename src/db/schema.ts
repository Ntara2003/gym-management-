import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["owner", "staff"] }).notNull().default("staff"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

export const plans = sqliteTable("plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  priceCents: integer("price_cents").notNull(),
  durationDays: integer("duration_days").notNull(),
  description: text("description").notNull().default(""),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const members = sqliteTable(
  "members",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull().default(""),
    idNumber: text("id_number"),
    emergencyContactName: text("emergency_contact_name").notNull(),
    emergencyContactPhone: text("emergency_contact_phone").notNull(),
    status: text("status", { enum: ["active", "frozen", "cancelled"] })
      .notNull()
      .default("active"),
    notes: text("notes").notNull().default(""),
    joinedAt: text("joined_at").notNull(),
    photoPath: text("photo_path"),
    photoConsentAt: text("photo_consent_at"),
    biometricUserId: integer("biometric_user_id").unique(),
    biometricEnrolledAt: text("biometric_enrolled_at"),
    biometricConsentAt: text("biometric_consent_at"),
  },
  (table) => [index("idx_members_full_name").on(table.fullName)]
);

export const memberships = sqliteTable(
  "memberships",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    planId: integer("plan_id")
      .notNull()
      .references(() => plans.id),
    startDate: text("start_date").notNull(), // YYYY-MM-DD in Africa/Johannesburg
    endDate: text("end_date").notNull(), // YYYY-MM-DD in Africa/Johannesburg
    status: text("status", { enum: ["active", "expired", "cancelled"] })
      .notNull()
      .default("active"),
  },
  (table) => [
    index("idx_memberships_member_id").on(table.memberId),
    index("idx_memberships_plan_id").on(table.planId),
    index("idx_memberships_end_date").on(table.endDate),
  ]
);

export const payments = sqliteTable(
  "payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    membershipId: integer("membership_id").references(() => memberships.id, {
      onDelete: "set null",
    }),
    amountCents: integer("amount_cents").notNull(),
    method: text("method", { enum: ["cash", "card", "eft"] }).notNull(),
    reference: text("reference").notNull().default(""),
    receiptNumber: text("receipt_number").notNull().unique(),
    paidAt: text("paid_at").notNull(),
    receivedByUserId: integer("received_by_user_id")
      .notNull()
      .references(() => users.id),
  },
  (table) => [
    index("idx_payments_member_id").on(table.memberId),
    index("idx_payments_membership_id").on(table.membershipId),
    index("idx_payments_received_by").on(table.receivedByUserId),
    index("idx_payments_paid_at").on(table.paidAt),
  ]
);

export const checkins = sqliteTable(
  "checkins",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    checkedInAt: text("checked_in_at").notNull(),
    source: text("source", { enum: ["manual", "gate"] }).notNull(),
    recordedByUserId: integer("recorded_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("idx_checkins_member_id").on(table.memberId),
    index("idx_checkins_recorded_by").on(table.recordedByUserId),
    index("idx_checkins_checked_in_at").on(table.checkedInAt),
  ]
);

export const devices = sqliteTable("devices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  serialNumber: text("serial_number").notNull().unique(),
  type: text("type", { enum: ["simulator", "zkteco"] }).notNull(),
  location: text("location").notNull().default("Main Turnstile"),
  secretHash: text("secret_hash").notNull(),
  lastSeenAt: text("last_seen_at"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const accessEvents = sqliteTable(
  "access_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    deviceId: integer("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
    biometricUserId: integer("biometric_user_id"),
    occurredAt: text("occurred_at").notNull(),
    result: text("result", { enum: ["allowed", "denied"] }).notNull(),
    reason: text("reason").notNull(),
    paymentStatusAtScan: text("payment_status_at_scan").notNull(),
    overrideByUserId: integer("override_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    overrideReason: text("override_reason"),
  },
  (table) => [
    index("idx_access_events_device_id").on(table.deviceId),
    index("idx_access_events_member_id").on(table.memberId),
    index("idx_access_events_override_by").on(table.overrideByUserId),
    index("idx_access_events_occurred_at").on(table.occurredAt),
  ]
);

export const deviceCommands = sqliteTable(
  "device_commands",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    deviceId: integer("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    command: text("command", { enum: ["enable_user", "disable_user"] }).notNull(),
    biometricUserId: integer("biometric_user_id").notNull(),
    status: text("status", { enum: ["pending", "sent", "done", "failed"] })
      .notNull()
      .default("pending"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    sentAt: text("sent_at"),
  },
  (table) => [
    index("idx_device_commands_device_id").on(table.deviceId),
    index("idx_device_commands_status").on(table.status),
  ]
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});