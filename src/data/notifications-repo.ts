import type { StationApplicationRecord } from "@/domain/ar01-types";
import type {
  NotificationItem,
  NotificationKind,
} from "@/domain/feedback-types";
import { getAppDb } from "./db";
import type { SessionUser } from "./session";
import {
  findActiveNbtcOfficers,
  findAssociationsForProvince,
} from "./users-repo";

interface NotificationRow {
  id: number;
  recipient_key: string;
  title: string;
  body: string;
  link_url: string;
  kind: string;
  is_read: number;
  created_at: string;
}

function rowToNotification(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    linkUrl: row.link_url || "/",
    kind: (row.kind as NotificationKind) || "info",
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

export function createNotification(
  recipientKey: string,
  title: string,
  body: string,
  linkUrl: string,
  kind: NotificationKind = "info",
): void {
  const cleanKey = recipientKey.trim();
  if (!cleanKey) return;
  const db = getAppDb();
  db.prepare(`
    INSERT INTO notifications (
      recipient_key, title, body, link_url, kind, is_read, created_at
    ) VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(
    cleanKey,
    title.trim(),
    body.trim(),
    linkUrl.trim() || "/",
    kind,
    new Date().toISOString(),
  );
}

export function notifyAdmins(
  title: string,
  body: string,
  linkUrl: string,
  kind: NotificationKind = "info",
): void {
  createNotification("admin", title, body, linkUrl, kind);
}

export function notifyControlAssociationsForProvince(
  province: string,
  title: string,
  body: string,
  linkUrl = "/admin",
  kind: NotificationKind = "application",
): void {
  const associations = findAssociationsForProvince(province);
  for (const assoc of associations) {
    createNotification(`user:${assoc.id}`, title, body, linkUrl, kind);
  }
}

export function notifyNbtcOfficers(
  title: string,
  body: string,
  linkUrl = "/admin",
  kind: NotificationKind = "application",
): void {
  const officers = findActiveNbtcOfficers();
  for (const officer of officers) {
    createNotification(`user:${officer.id}`, title, body, linkUrl, kind);
  }
}

export function notifyApplicantInApp(
  record: StationApplicationRecord,
  title: string,
  body: string,
  linkUrl = "/my-applications",
  kind: NotificationKind = "application",
): void {
  if (typeof record.applicantUserId === "number") {
    createNotification(
      `user:${record.applicantUserId}`,
      title,
      body,
      linkUrl,
      kind,
    );
  } else if (record.payload.email?.trim()) {
    createNotification(
      `email:${record.payload.email.trim().toLowerCase()}`,
      title,
      body,
      linkUrl,
      kind,
    );
  }
}

function getRecipientKeysForUser(user: SessionUser): string[] {
  const keys = new Set<string>();
  if (user.role === "admin") {
    keys.add("admin");
  }
  if (typeof user.id === "number") {
    keys.add(`user:${user.id}`);
  }
  if (user.email?.trim()) {
    keys.add(`email:${user.email.trim().toLowerCase()}`);
  }
  return Array.from(keys);
}

export function listNotificationsForUser(
  user: SessionUser,
  limit = 30,
): { items: NotificationItem[]; unreadCount: number } {
  const keys = getRecipientKeysForUser(user);
  if (keys.length === 0) return { items: [], unreadCount: 0 };

  const db = getAppDb();
  const placeholders = keys.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT * FROM notifications WHERE recipient_key IN (${placeholders}) ORDER BY id DESC LIMIT ?`,
    )
    .all(...keys, limit) as unknown as NotificationRow[];

  const countRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM notifications WHERE recipient_key IN (${placeholders}) AND is_read = 0`,
    )
    .get(...keys) as { cnt: number };

  return {
    items: rows.map(rowToNotification),
    unreadCount: Number(countRow?.cnt ?? 0),
  };
}

export function markNotificationsReadForUser(
  user: SessionUser,
  ids?: number[],
): void {
  const keys = getRecipientKeysForUser(user);
  if (keys.length === 0) return;

  const db = getAppDb();
  const keyPlaceholders = keys.map(() => "?").join(", ");

  if (Array.isArray(ids) && ids.length > 0) {
    const cleanIds = ids.filter((n) => Number.isInteger(n) && n > 0);
    if (cleanIds.length === 0) return;
    const idPlaceholders = cleanIds.map(() => "?").join(", ");
    db.prepare(
      `UPDATE notifications SET is_read = 1 WHERE recipient_key IN (${keyPlaceholders}) AND id IN (${idPlaceholders})`,
    ).run(...keys, ...cleanIds);
    return;
  }

  db.prepare(
    `UPDATE notifications SET is_read = 1 WHERE recipient_key IN (${keyPlaceholders}) AND is_read = 0`,
  ).run(...keys);
}
