PRAGMA foreign_keys=ON;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'staff',active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,price_cents INTEGER NOT NULL,duration_days INTEGER NOT NULL,description TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS members(id INTEGER PRIMARY KEY AUTOINCREMENT,full_name TEXT NOT NULL,phone TEXT NOT NULL,email TEXT NOT NULL DEFAULT '',id_number TEXT,emergency_contact_name TEXT NOT NULL,emergency_contact_phone TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active',notes TEXT NOT NULL DEFAULT '',joined_at TEXT NOT NULL,photo_path TEXT,photo_consent_at TEXT,biometric_user_id INTEGER UNIQUE,biometric_enrolled_at TEXT,biometric_consent_at TEXT);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_members_full_name ON members(full_name);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS memberships(id INTEGER PRIMARY KEY AUTOINCREMENT,member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,plan_id INTEGER NOT NULL REFERENCES plans(id),start_date TEXT NOT NULL,end_date TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_memberships_member_id ON memberships(member_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_memberships_plan_id ON memberships(plan_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_memberships_end_date ON memberships(end_date);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY AUTOINCREMENT,member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,membership_id INTEGER REFERENCES memberships(id) ON DELETE SET NULL,amount_cents INTEGER NOT NULL,method TEXT NOT NULL,reference TEXT NOT NULL DEFAULT '',receipt_number TEXT NOT NULL UNIQUE,paid_at TEXT NOT NULL,received_by_user_id INTEGER NOT NULL REFERENCES users(id));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_payments_member_id ON payments(member_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_payments_membership_id ON payments(membership_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_payments_received_by ON payments(received_by_user_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_payments_paid_at ON payments(paid_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS checkins(id INTEGER PRIMARY KEY AUTOINCREMENT,member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,checked_in_at TEXT NOT NULL,source TEXT NOT NULL,recorded_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_checkins_member_id ON checkins(member_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_checkins_recorded_by ON checkins(recorded_by_user_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_checkins_checked_in_at ON checkins(checked_in_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS devices(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,serial_number TEXT NOT NULL UNIQUE,type TEXT NOT NULL,location TEXT NOT NULL DEFAULT 'Main Turnstile',secret_hash TEXT NOT NULL,last_seen_at TEXT,active INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS access_events(id INTEGER PRIMARY KEY AUTOINCREMENT,device_id INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE,member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,biometric_user_id INTEGER,occurred_at TEXT NOT NULL,result TEXT NOT NULL,reason TEXT NOT NULL,payment_status_at_scan TEXT NOT NULL,override_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,override_reason TEXT);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_access_events_device_id ON access_events(device_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_access_events_member_id ON access_events(member_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_access_events_override_by ON access_events(override_by_user_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_access_events_occurred_at ON access_events(occurred_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS device_commands(id INTEGER PRIMARY KEY AUTOINCREMENT,device_id INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE,command TEXT NOT NULL,biometric_user_id INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,sent_at TEXT);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_device_commands_device_id ON device_commands(device_id);
--> statement-breakpoint CREATE INDEX IF NOT EXISTS idx_device_commands_status ON device_commands(status);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
--> statement-breakpoint
