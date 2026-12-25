import { NextRequest, NextResponse } from "next/server";
import {
  listNotificationsForUser,
  markNotificationsReadForUser,
} from "@/data/notifications-repo";
import { getCurrentSessionUser } from "@/data/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json({ items: [], unreadCount: 0 });
  }
  const data = listNotificationsForUser(user, 30);
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { ids?: number[]; markAll?: boolean } = {};
  try {
    body = (await request.json()) as { ids?: number[]; markAll?: boolean };
  } catch {
    // default mark all
  }

  if (body.markAll || !Array.isArray(body.ids)) {
    markNotificationsReadForUser(user);
  } else {
    markNotificationsReadForUser(user, body.ids);
  }

  const data = listNotificationsForUser(user, 30);
  return NextResponse.json({ ok: true, ...data });
}
