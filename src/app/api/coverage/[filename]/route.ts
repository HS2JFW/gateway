import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getCoverageDataDir } from "@/data/data-dir";

export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const safeName = path.basename(decodeURIComponent(filename));

  if (!/^[A-Za-z0-9_.-]+\.(png|jpg|jpeg|webp)$/i.test(safeName)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";

  // 1. Check runtime uploaded persistent volume first
  const uploadedPath = path.join(getCoverageDataDir(), safeName);
  // 2. Fallback to bundled public/coverage/
  const bundledPath = path.join(process.cwd(), "public", "coverage", safeName);

  const resolvedPath = fs.existsSync(uploadedPath)
    ? uploadedPath
    : fs.existsSync(bundledPath)
      ? bundledPath
      : null;

  if (!resolvedPath) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const fileBuffer = fs.readFileSync(resolvedPath);
  return new NextResponse(fileBuffer, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=300, stale-while-revalidate=86400",
    },
  });
}
