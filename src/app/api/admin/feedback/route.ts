import { NextRequest, NextResponse } from "next/server";
import {
  deleteFeedbackItem,
  listFeedbackItems,
  updateFeedbackItem,
} from "@/data/feedback-repo";
import { getCurrentSessionUser } from "@/data/session";
import type { FeedbackStatus } from "@/domain/feedback-types";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ items: listFeedbackItems() });
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json()) as {
    id?: number;
    status?: FeedbackStatus;
    adminNote?: string;
  };
  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid feedback ID" }, { status: 400 });
  }

  const updated = updateFeedbackItem(id, {
    status: body.status,
    adminNote: body.adminNote,
  });
  if (!updated) {
    return NextResponse.json({ error: "ไม่พบรายการ Feedback" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, item: updated });
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const id = Number(request.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid feedback ID" }, { status: 400 });
  }
  deleteFeedbackItem(id);
  return NextResponse.json({ ok: true });
}
