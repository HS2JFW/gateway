import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import {
  createLocalUser,
  deleteUser,
  listUsers,
  updateUserByAdmin,
  type UserRole,
} from "@/data/users-repo";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ items: listUsers() });
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      email?: string;
      name?: string;
      password?: string;
      callsign?: string;
      role?: UserRole;
      assignedProvinces?: string[];
      associationName?: string;
      associationEmail?: string;
    };

    const user = createLocalUser({
      email: body.email ?? "",
      name: body.name ?? "",
      password: body.password ?? "",
      callsign: body.callsign,
      role: body.role,
      assignedProvinces: body.assignedProvinces,
      associationName: body.associationName,
      associationEmail: body.associationEmail,
    });

    return NextResponse.json({ ok: true, user }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "สร้างผู้ใช้ไม่สำเร็จ" },
      { status: 400 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      id?: number;
      name?: string;
      email?: string;
      callsign?: string;
      role?: UserRole;
      assignedProvinces?: string[];
      associationName?: string;
      associationEmail?: string;
      active?: boolean;
      newPassword?: string;
    };

    if (!body.id || !Number.isInteger(Number(body.id))) {
      return NextResponse.json({ error: "Missing user id" }, { status: 400 });
    }

    const updated = updateUserByAdmin(Number(body.id), body);
    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, user: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "อัปเดตผู้ใช้ไม่สำเร็จ" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = Number(request.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }

  const deleted = deleteUser(id);
  if (!deleted) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
