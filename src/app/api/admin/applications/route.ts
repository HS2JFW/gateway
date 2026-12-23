import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import {
  deleteStationApplication,
  listStationApplications,
  updateStationApplicationReview,
} from "@/data/applications-repo";
import type {
  ApplicationStatus,
  Ar01AssociationSection,
} from "@/domain/ar01-types";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ items: listStationApplications() });
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      referenceCode?: string;
      status?: ApplicationStatus;
      adminNote?: string;
      association?: Partial<Ar01AssociationSection>;
    };

    if (!body.referenceCode?.trim()) {
      return NextResponse.json(
        { error: "Missing referenceCode" },
        { status: 400 },
      );
    }

    const updated = updateStationApplicationReview(body.referenceCode, {
      status: body.status,
      adminNote: body.adminNote,
      association: body.association,
    });

    if (!updated) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ record: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ไม่สามารถอัปเดตคำขอได้";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const ref = request.nextUrl.searchParams.get("ref")?.trim();
  if (!ref) {
    return NextResponse.json({ error: "Missing ref" }, { status: 400 });
  }
  const deleted = deleteStationApplication(ref);
  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
