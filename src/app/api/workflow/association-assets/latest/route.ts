import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getAssociationAssetsDataDir } from "@/data/data-dir";
import { getCurrentSessionUser } from "@/data/session";

export const dynamic = "force-dynamic";

function hasLatest(userId: string | number, kind: "signature" | "stamp"): boolean {
  const dir = getAssociationAssetsDataDir();
  if (!fs.existsSync(dir)) return false;
  const safeId = String(userId).replace(/[^A-Za-z0-9_-]/g, "_");
  for (const ext of [".png", ".jpg", ".webp"]) {
    if (fs.existsSync(path.join(dir, `latest-u${safeId}-${kind}${ext}`))) {
      return true;
    }
  }
  return false;
}

export async function GET() {
  const user = await getCurrentSessionUser();
  if (!user || !["admin", "control_association"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({
    hasLatestSignature: hasLatest(user.id, "signature"),
    hasLatestStamp: hasLatest(user.id, "stamp"),
  });
}
