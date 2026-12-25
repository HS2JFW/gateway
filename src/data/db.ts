import path from "path";
import { DatabaseSync } from "node:sqlite";
import { ensureDataDir, getDataDir } from "./data-dir";

let dbInstance: DatabaseSync | null = null;
let dbInstancePath = "";

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string,
) {
  const cols = db
    .prepare(`PRAGMA table_info(${table})`)
    .all() as unknown as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function getAppDb(): DatabaseSync {
  const targetPath = path.join(getDataDir(), "gateway.db");
  if (dbInstance && dbInstancePath === targetPath) {
    return dbInstance;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close error
    }
  }

  ensureDataDir();
  const db = new DatabaseSync(targetPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT,
      name TEXT NOT NULL,
      callsign TEXT NOT NULL DEFAULT '',
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'applicant',
      provider TEXT NOT NULL DEFAULT 'local',
      provider_id TEXT,
      assigned_provinces_json TEXT NOT NULL DEFAULT '[]',
      association_name TEXT NOT NULL DEFAULT '',
      association_email TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_pid
      ON users(provider, provider_id) WHERE provider_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

    CREATE TABLE IF NOT EXISTS station_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL UNIQUE,
      download_token_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted',
      applicant_name TEXT NOT NULL,
      applicant_callsign TEXT NOT NULL,
      station_province TEXT NOT NULL,
      station_type TEXT NOT NULL,
      reason TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      association_json TEXT NOT NULL,
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_station_apps_created ON station_applications(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_station_apps_status ON station_applications(status);

    CREATE TABLE IF NOT EXISTS application_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_app_events_ref ON application_events(reference_code, id DESC);

    CREATE TABLE IF NOT EXISTS feedback_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL DEFAULT 'bug',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      reporter_name TEXT NOT NULL DEFAULT '',
      reporter_callsign TEXT NOT NULL DEFAULT '',
      reporter_email TEXT NOT NULL DEFAULT '',
      page_path TEXT NOT NULL DEFAULT '/',
      status TEXT NOT NULL DEFAULT 'new',
      admin_note TEXT NOT NULL DEFAULT '',
      user_id INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback_items(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback_items(status);

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_key TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      link_url TEXT NOT NULL DEFAULT '/',
      kind TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_key, is_read, id DESC);

    CREATE TABLE IF NOT EXISTS license_expiry_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL,
      tier TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      UNIQUE(reference_code, tier)
    );
  `);

  // Safe additive migrations for existing station_applications tables
  ensureColumn(db, "station_applications", "applicant_user_id", "INTEGER");
  ensureColumn(
    db,
    "station_applications",
    "license_json",
    "TEXT NOT NULL DEFAULT '{}'",
  );

  // Normalize legacy statuses to the 5-stage workflow states
  db.exec(`
    UPDATE station_applications SET status = 'submitted' WHERE status IN ('pending', 'reviewing');
    UPDATE station_applications SET status = 'association_approved' WHERE status = 'approved';
    UPDATE station_applications SET status = 'association_rejected' WHERE status = 'rejected';
  `);

  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}
