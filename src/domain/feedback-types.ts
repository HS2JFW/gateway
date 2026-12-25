export type FeedbackCategory = "bug" | "feature" | "station_data" | "other";

export type FeedbackStatus = "new" | "in_progress" | "resolved";

export interface FeedbackRecord {
  id: number;
  category: FeedbackCategory;
  subject: string;
  message: string;
  reporterName: string;
  reporterCallsign: string;
  reporterEmail: string;
  pagePath: string;
  status: FeedbackStatus;
  adminNote: string;
  userId: number | null;
  createdAt: string;
  updatedAt: string;
}

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: "แจ้งปัญหา / บั๊ก",
  feature: "เสนอแนะฟีเจอร์",
  station_data: "แจ้งข้อมูลสถานีผิดพลาด",
  other: "อื่นๆ",
};

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: "ใหม่",
  in_progress: "กำลังดำเนินการ",
  resolved: "แก้ไขแล้ว",
};

export type NotificationKind = "feedback" | "application" | "revision" | "license" | "info";

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  linkUrl: string;
  kind: NotificationKind;
  isRead: boolean;
  createdAt: string;
}
