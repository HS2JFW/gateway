import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import { sendTestEmail } from "@/data/mailer";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { to?: string };
  const result = await sendTestEmail(body.to ?? "");
  if (!result.sent) {
    return NextResponse.json(
      { error: result.error ?? "ส่งอีเมลทดสอบไม่สำเร็จ" },
      { status: 400 },
    );
  }
  return NextResponse.json({ ok: true, recipients: result.recipients });
}
