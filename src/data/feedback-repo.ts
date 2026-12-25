import type {
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
} from "@/domain/feedback-types";
import { getAppDb } from "./db";

const FEEDBACK_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const FEEDBACK_MAX_PER_IP = 10;
const feedbackAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkFeedbackRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const entry = feedbackAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    feedbackAttempts.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= FEEDBACK_MAX_PER_IP) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFeedbackAttempt(ip: string): void {
  const now = Date.now();
  const entry = feedbackAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    feedbackAttempts.set(ip, { count: 1, resetAt: now + FEEDBACK_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

interface FeedbackRow {
  id: number;
  category: string;
  subject: string;
  message: string;
  reporter_name: string;
  reporter_callsign: string;
  reporter_email: string;
  page_path: string;
  status: string;
  admin_note: string;
  user_id: number | null;
  created_at: string;
  updated_at: string;
}

const VALID_CATEGORIES: FeedbackCategory[] = [
  "bug",
  "feature",
  "station_data",
  "other",
];
const VALID_STATUSES: FeedbackStatus[] = ["new", "in_progress", "resolved"];

function rowToFeedback(row: FeedbackRow): FeedbackRecord {
  return {
    id: row.id,
    category: VALID_CATEGORIES.includes(row.category as FeedbackCategory)
      ? (row.category as FeedbackCategory)
      : "other",
    subject: row.subject,
    message: row.message,
    reporterName: row.reporter_name ?? "",
    reporterCallsign: row.reporter_callsign ?? "",
    reporterEmail: row.reporter_email ?? "",
    pagePath: row.page_path ?? "/",
    status: VALID_STATUSES.includes(row.status as FeedbackStatus)
      ? (row.status as FeedbackStatus)
      : "new",
    adminNote: row.admin_note ?? "",
    userId: row.user_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createFeedbackItem(input: {
  category: FeedbackCategory;
  subject: string;
  message: string;
  reporterName?: string;
  reporterCallsign?: string;
  reporterEmail?: string;
  pagePath?: string;
  userId?: number | null;
}): FeedbackRecord {
  const db = getAppDb();
  const now = new Date().toISOString();
  const category: FeedbackCategory = VALID_CATEGORIES.includes(input.category)
    ? input.category
    : "other";
  const res = db
    .prepare(`
      INSERT INTO feedback_items (
        category, subject, message, reporter_name, reporter_callsign,
        reporter_email, page_path, status, admin_note, user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?, ?)
    `)
    .run(
      category,
      input.subject.trim(),
      input.message.trim(),
      (input.reporterName ?? "").trim(),
      (input.reporterCallsign ?? "").trim().toUpperCase(),
      (input.reporterEmail ?? "").trim(),
      (input.pagePath ?? "/").trim() || "/",
      input.userId ?? null,
      now,
      now,
    );

  const row = db
    .prepare("SELECT * FROM feedback_items WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as unknown as FeedbackRow;
  return rowToFeedback(row);
}

export function listFeedbackItems(): FeedbackRecord[] {
  const db = getAppDb();
  const rows = db
    .prepare("SELECT * FROM feedback_items ORDER BY created_at DESC, id DESC LIMIT 200")
    .all() as unknown as FeedbackRow[];
  return rows.map(rowToFeedback);
}

export function updateFeedbackItem(
  id: number,
  patch: { status?: FeedbackStatus; adminNote?: string },
): FeedbackRecord | null {
  const db = getAppDb();
  const existing = db
    .prepare("SELECT * FROM feedback_items WHERE id = ?")
    .get(id) as unknown as FeedbackRow | undefined;
  if (!existing) return null;

  const nextStatus: FeedbackStatus =
    patch.status && VALID_STATUSES.includes(patch.status)
      ? patch.status
      : (existing.status as FeedbackStatus);
  const nextNote =
    patch.adminNote !== undefined ? patch.adminNote.trim() : existing.admin_note;

  db.prepare(`
    UPDATE feedback_items
    SET status = ?, admin_note = ?, updated_at = ?
    WHERE id = ?
  `).run(nextStatus, nextNote, new Date().toISOString(), id);

  const updated = db
    .prepare("SELECT * FROM feedback_items WHERE id = ?")
    .get(id) as unknown as FeedbackRow;
  return rowToFeedback(updated);
}

export function deleteFeedbackItem(id: number): boolean {
  const db = getAppDb();
  const res = db.prepare("DELETE FROM feedback_items WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}
