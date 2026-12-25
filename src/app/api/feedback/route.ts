import { NextRequest, NextResponse } from "next/server";
import {
  checkFeedbackRateLimit,
  createFeedbackItem,
  recordFeedbackAttempt,
} from "@/data/feedback-repo";
import { notifyAdminNewFeedback } from "@/data/mailer";
import { notifyAdmins } from "@/data/notifications-repo";
import { getCurrentSessionUser } from "@/data/session";
import {
  FEEDBACK_CATEGORY_LABELS,
  type FeedbackCategory,
} from "@/domain/feedback-types";

export const dynamic = "force-dynamic";

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkFeedbackRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `คุณส่ง Feedback บ่อยเกินไป กรุณาลองใหม่ในอีก ${Math.ceil(limit.retryAfterSeconds / 60)} นาที`,
      },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "รูปแบบข้อมูลไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  // Honeypot anti-spam check
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ error: "Rejected" }, { status: 400 });
  }

  const subject = String(body.subject ?? "").trim();
  const message = String(body.message ?? "").trim();
  if (!subject || subject.length < 2) {
    return NextResponse.json({ error: "กรุณากรอกหัวข้อ Feedback" }, { status: 400 });
  }
  if (!message || message.length < 5) {
    return NextResponse.json(
      { error: "กรุณากรอกรายละเอียดอย่างน้อย 5 ตัวอักษร" },
      { status: 400 },
    );
  }

  const sessionUser = await getCurrentSessionUser();
  const category = String(body.category ?? "bug") as FeedbackCategory;

  const item = createFeedbackItem({
    category,
    subject: subject.slice(0, 160),
    message: message.slice(0, 3000),
    reporterName: String(body.reporterName ?? sessionUser?.name ?? "").slice(0, 100),
    reporterCallsign: String(
      body.reporterCallsign ?? sessionUser?.callsign ?? "",
    ).slice(0, 32),
    reporterEmail: String(body.reporterEmail ?? sessionUser?.email ?? "").slice(0, 120),
    pagePath: String(body.pagePath ?? "/").slice(0, 200),
    userId: sessionUser && typeof sessionUser.id === "number" ? sessionUser.id : null,
  });
  recordFeedbackAttempt(ip);

  // Create in-app notification for Admins
  const catLabel = FEEDBACK_CATEGORY_LABELS[item.category] ?? item.category;
  notifyAdmins(
    `Feedback ใหม่ (${catLabel})`,
    `${item.subject}${item.reporterCallsign ? ` · โดย ${item.reporterCallsign}` : ""}`,
    "/admin",
    "feedback",
  );

  // Send SMTP email to Admin Notify Email (best-effort)
  await notifyAdminNewFeedback(item).catch(() => {});

  return NextResponse.json({ ok: true, id: item.id }, { status: 201 });
}
