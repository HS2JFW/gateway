import { NextRequest, NextResponse } from "next/server";
import { listStationApplications } from "@/data/applications-repo";
import { getEffectiveConfig } from "@/data/config-store";
import { getGatewayDataset } from "@/data/sheets-repository";
import {
  STATION_TYPE_LABELS,
  type StationTypeOption,
} from "@/domain/ar01-types";
import {
  evaluateFrequencyCoordination,
  extractFrequencyMhz,
  isInactiveStationStatus,
  type ExistingStationRef,
} from "@/domain/frequency-coordination";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: {
    latitude?: number | string;
    longitude?: number | string;
    stationType?: StationTypeOption;
    excludeReferenceCode?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const lat = Number(body.latitude);
  const lng = Number(body.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { error: "กรุณาระบุพิกัด Latitude และ Longitude ที่ถูกต้อง" },
      { status: 400 },
    );
  }

  const stationType: StationTypeOption =
    body.stationType && body.stationType in STATION_TYPE_LABELS
      ? body.stationType
      : "echolink";

  const cfg = getEffectiveConfig();
  const existingStations: ExistingStationRef[] = [];

  // 1. Active stations from Google Sheet (excluding Off-Air / Cancelled)
  try {
    const dataset = await getGatewayDataset({ includeHiddenColumns: true });
    for (const s of dataset.stations) {
      if (
        s.latitude === null ||
        s.longitude === null ||
        s.frequencyMhz === null ||
        isInactiveStationStatus(s.status)
      ) {
        continue;
      }
      existingStations.push({
        callsign: s.callsign,
        province: s.province,
        frequencyMhz: s.frequencyMhz,
        latitude: s.latitude,
        longitude: s.longitude,
        source: "sheet",
        status: s.status,
      });
    }
  } catch (err) {
    console.warn("[/api/frequency-coordination] Sheet load skipped:", err);
  }

  // 2. Active AR-01 applications from SQLite (submitted / association_approved / license_issued)
  try {
    const apps = listStationApplications();
    for (const app of apps) {
      if (
        body.excludeReferenceCode &&
        app.referenceCode === body.excludeReferenceCode
      ) {
        continue;
      }
      if (
        !["submitted", "association_approved", "license_issued"].includes(
          app.status,
        )
      ) {
        continue;
      }
      const aLat = Number(app.payload.latitude);
      const aLng = Number(app.payload.longitude);
      if (!Number.isFinite(aLat) || !Number.isFinite(aLng)) continue;

      const freqStr =
        app.license?.assignedFrequency || app.payload.expectedFrequency1;
      const freqMhz = extractFrequencyMhz(freqStr);
      if (freqMhz === null) continue;

      existingStations.push({
        callsign:
          app.license?.stationCallsign ||
          `${app.payload.applicantCallsign} (คำขอ AR-01)`,
        province: app.payload.stationProvince,
        frequencyMhz: freqMhz,
        latitude: aLat,
        longitude: aLng,
        source: "application",
        status: app.status,
      });
    }
  } catch (err) {
    console.warn("[/api/frequency-coordination] SQLite load skipped:", err);
  }

  const result = evaluateFrequencyCoordination({
    latitude: lat,
    longitude: lng,
    stationType,
    existingStations,
    coChannelMinKm: cfg.cache.coChannelMinKm,
    adjacentChannelMinKm: cfg.cache.adjacentChannelMinKm,
  });

  return NextResponse.json(result);
}
