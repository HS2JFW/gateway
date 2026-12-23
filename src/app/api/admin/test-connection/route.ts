import { google } from "googleapis";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import {
  getEffectiveConfig,
  getServiceAccountCredentialsFromConfig,
} from "@/data/config-store";
import { parseSheetValues } from "@/domain/parser";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      spreadsheetId?: string;
      range?: string;
      serviceAccountJson?: string;
    };

    const cfg = getEffectiveConfig();
    const spreadsheetId =
      body.spreadsheetId?.trim() || cfg.sheets.spreadsheetId;
    const range = body.range?.trim() || cfg.sheets.range || "A:O";

    if (!spreadsheetId) {
      return NextResponse.json(
        { error: "กรุณาระบุ Google Spreadsheet ID ก่อนทดสอบการเชื่อมต่อ" },
        { status: 400 },
      );
    }

    let credentials: { client_email: string; private_key: string } | null = null;
    if (body.serviceAccountJson?.trim()) {
      const parsed = JSON.parse(body.serviceAccountJson.trim()) as {
        client_email?: string;
        private_key?: string;
      };
      if (!parsed.client_email || !parsed.private_key) {
        return NextResponse.json(
          { error: "Service Account JSON ต้องมี client_email และ private_key" },
          { status: 400 },
        );
      }
      credentials = {
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, "\n"),
      };
    } else {
      credentials = getServiceAccountCredentialsFromConfig().credentials;
    }

    if (!credentials) {
      return NextResponse.json(
        { error: "ยังไม่ได้ตั้งค่า Google Service Account JSON" },
        { status: 400 },
      );
    }

    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
    });
    const sheets = google.sheets({ version: "v4", auth });

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
      valueRenderOption: "FORMATTED_VALUE",
    });

    const rows = (response.data.values ?? []) as string[][];
    const headers = rows[0] ?? [];
    const stations = parseSheetValues(rows, {
      mismatchThresholdKm: cfg.cache.mismatchThresholdKm,
    });
    const issueCount = stations.filter((s) => s.qualityIssues.length > 0).length;

    return NextResponse.json({
      ok: true,
      rowCount: Math.max(0, rows.length - 1),
      stationCount: stations.length,
      issueCount,
      headers,
      serviceAccountEmail: credentials.client_email,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "ไม่สามารถเชื่อมต่อ Google Sheets ได้";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
