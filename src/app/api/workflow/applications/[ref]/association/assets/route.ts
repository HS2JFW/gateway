import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import {
  getStationApplicationByRef,
  recordApplicationEvent,
  updateStationApplicationReview,
} from "@/data/applications-repo";
import {
  ensureAssociationAssetsDataDir,
  getAssociationAssetsDataDir,
} from "@/data/data-dir";
import { getCurrentSessionUser } from "@/data/session";
import { isAssociationSectionLocked } from "@/domain/ar01-types";

export const dynamic = "force-dynamic";

const MAX_ASSET_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

type AssetKind = "signature" | "stamp";

function getUserAssetKey(userId: string | number): string {
  return String(userId).replace(/[^A-Za-z0-9_-]/g, "_");
}

function findLatestUserAsset(
  userId: string | number,
  kind: AssetKind,
): string | null {
  const dir = getAssociationAssetsDataDir();
  if (!fs.existsSync(dir)) return null;
  const prefix = `latest-u${getUserAssetKey(userId)}-${kind}`;
  for (const ext of [".png", ".jpg", ".webp"]) {
    const candidate = `${prefix}${ext}`;
    if (fs.existsSync(path.join(dir, candidate))) {
      return candidate;
    }
  }
  return null;
}

function saveLatestUserAsset(
  userId: string | number,
  kind: AssetKind,
  ext: string,
  buffer: Buffer,
): void {
  const dir = ensureAssociationAssetsDataDir();
  const prefix = `latest-u${getUserAssetKey(userId)}-${kind}`;
  // Clean up any previous extension
  for (const oldExt of [".png", ".jpg", ".webp"]) {
    const oldPath = path.join(dir, `${prefix}${oldExt}`);
    if (fs.existsSync(oldPath)) {
      try {
        fs.unlinkSync(oldPath);
      } catch {
        // ignore cleanup error
      }
    }
  }
  fs.writeFileSync(path.join(dir, `${prefix}${ext}`), buffer);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ ref: string }> },
) {
  const user = await getCurrentSessionUser();
  if (!user || !["admin", "control_association"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { ref } = await context.params;
  const found = getStationApplicationByRef(decodeURIComponent(ref));
  if (!found) {
    return NextResponse.json({ error: "ไม่พบคำขอ" }, { status: 404 });
  }

  if (
    user.role === "control_association" &&
    !user.assignedProvinces.includes(found.record.payload.stationProvince)
  ) {
    return NextResponse.json(
      { error: "คุณไม่มีสิทธิ์จัดการคำขอของจังหวัดนี้" },
      { status: 403 },
    );
  }

  if (isAssociationSectionLocked(found.record.status)) {
    return NextResponse.json(
      {
        error:
          "คำขอนี้ถูกส่งต่อให้ กสทช. หรือดำเนินการเสร็จสิ้นแล้ว ไม่สามารถแก้ไขลายเซ็นหรือตราประทับได้",
      },
      { status: 409 },
    );
  }

  const contentType = request.headers.get("content-type") || "";
  const safeRef = found.record.referenceCode.replace(/[^A-Za-z0-9_-]/g, "_");

  // JSON actions: use_latest or remove
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as {
      kind?: AssetKind;
      action?: "use_latest" | "remove";
    };
    const kind = body.kind;
    if (kind !== "signature" && kind !== "stamp") {
      return NextResponse.json({ error: "Invalid asset kind" }, { status: 400 });
    }

    const fieldName =
      kind === "signature" ? "signerSignatureFile" : "associationStampFile";

    if (body.action === "remove") {
      const updated = updateStationApplicationReview(found.record.referenceCode, {
        association: { [fieldName]: "" },
      });
      return NextResponse.json({ ok: true, record: updated });
    }

    if (body.action === "use_latest") {
      const latestFile = findLatestUserAsset(user.id, kind);
      if (!latestFile) {
        return NextResponse.json(
          {
            error:
              kind === "signature"
                ? "ยังไม่มีลายเซ็นที่เคยบันทึกไว้สำหรับบัญชีนี้"
                : "ยังไม่มีตราประทับสมาคมที่เคยบันทึกไว้สำหรับบัญชีนี้",
          },
          { status: 404 },
        );
      }
      const dir = ensureAssociationAssetsDataDir();
      const ext = path.extname(latestFile).toLowerCase() || ".png";
      const snapshotName = `${kind}-${safeRef}-${Date.now()}${ext}`;
      fs.copyFileSync(path.join(dir, latestFile), path.join(dir, snapshotName));

      const updated = updateStationApplicationReview(found.record.referenceCode, {
        association: { [fieldName]: snapshotName },
      });
      recordApplicationEvent(
        found.record.referenceCode,
        user.name,
        user.role,
        kind === "signature" ? "association_signature_attached" : "association_stamp_attached",
        kind === "signature"
          ? "แนบลายเซ็นผู้ลงนาม (จากลายเซ็นล่าสุดของสมาคมฯ)"
          : "แนบตราประทับสมาคม (จากตราประทับล่าสุดของสมาคมฯ)",
      );
      return NextResponse.json({ ok: true, record: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  // Multipart upload
  const formData = await request.formData();
  const kind = formData.get("kind")?.toString() as AssetKind | undefined;
  const file = formData.get("file");

  if (kind !== "signature" && kind !== "stamp") {
    return NextResponse.json({ error: "Invalid asset kind" }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "กรุณาเลือกไฟล์รูปภาพ" }, { status: 400 });
  }
  if (file.size > MAX_ASSET_BYTES) {
    return NextResponse.json(
      { error: "ไฟล์รูปภาพต้องมีขนาดไม่เกิน 2 MB" },
      { status: 400 },
    );
  }

  const ext =
    ALLOWED_MIME[file.type] || path.extname(file.name).toLowerCase();
  if (![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
    return NextResponse.json(
      { error: "รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น" },
      { status: 400 },
    );
  }
  const normalizedExt = ext === ".jpeg" ? ".jpg" : ext;

  const buffer = Buffer.from(await file.arrayBuffer());
  const dir = ensureAssociationAssetsDataDir();
  const snapshotName = `${kind}-${safeRef}-${Date.now()}${normalizedExt}`;
  fs.writeFileSync(path.join(dir, snapshotName), buffer);

  // Also store reusable latest copy for this association account
  saveLatestUserAsset(user.id, kind, normalizedExt, buffer);

  const fieldName =
    kind === "signature" ? "signerSignatureFile" : "associationStampFile";
  const updated = updateStationApplicationReview(found.record.referenceCode, {
    association: { [fieldName]: snapshotName },
  });

  recordApplicationEvent(
    found.record.referenceCode,
    user.name,
    user.role,
    kind === "signature" ? "association_signature_attached" : "association_stamp_attached",
    kind === "signature"
      ? "แนบลายเซ็นผู้ลงนามในส่วนที่ 9"
      : "แนบตราประทับสมาคมในส่วนที่ 9",
  );

  return NextResponse.json({ ok: true, record: updated });
}
