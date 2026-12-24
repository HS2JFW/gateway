import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAssociationAssetsDataDir } from "@/data/data-dir";
import { getCurrentSessionUser } from "@/data/session";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> },
) {
  const user = await getCurrentSessionUser();
  if (
    !user ||
    !["admin", "control_association", "nbtc_officer"].includes(user.role)
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { filename } = await context.params;
  const safeName = path.basename(decodeURIComponent(filename));
  const ext = path.extname(safeName).toLowerCase();
  if (![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const filePath = path.join(getAssociationAssetsDataDir(), safeName);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const bytes = fs.readFileSync(filePath);
  const contentType =
    ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".webp"
        ? "image/webp"
        : "image/png";

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
