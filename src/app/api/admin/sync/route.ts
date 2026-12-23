import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import {
  getGatewayDataset,
  invalidateGatewayCache,
} from "@/data/sheets-repository";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    invalidateGatewayCache();
    const dataset = await getGatewayDataset({
      forceRefresh: true,
      includeHiddenColumns: true,
    });
    return NextResponse.json({
      ok: true,
      source: dataset.source,
      fetchedAt: dataset.fetchedAt,
      stationCount: dataset.stations.length,
      issueCount: dataset.stations.filter((s) => s.qualityIssues.length > 0)
        .length,
      warning: dataset.warning ?? null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ซิงค์ข้อมูลไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
