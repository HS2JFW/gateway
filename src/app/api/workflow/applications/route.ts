import { NextRequest, NextResponse } from "next/server";
import {
  canUserViewApplication,
  getApplicationEvents,
  getStationApplicationByRef,
  listApplicationsForUser,
} from "@/data/applications-repo";
import { getCurrentSessionUser } from "@/data/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ref = request.nextUrl.searchParams.get("ref")?.trim();
  if (ref) {
    const found = getStationApplicationByRef(ref);
    if (!found || !canUserViewApplication(user, found.record)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({
      record: found.record,
      events: getApplicationEvents(ref),
    });
  }

  return NextResponse.json({
    user,
    items: listApplicationsForUser(user),
  });
}
