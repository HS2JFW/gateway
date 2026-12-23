import type { GatewayStation } from "./types";

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC-4180 CSV with UTF-8 BOM for Thai Excel compatibility.
 */
export function stationsToCsv(stations: GatewayStation[]): string {
  const headers = [
    "Callsign",
    "Keeper",
    "Province",
    "Region",
    "Channel",
    "Frequency (MHz)",
    "Band",
    "CTCSS Tone",
    "Signal Mode",
    "Linked Network",
    "Status",
    "Grid Locator",
    "Latitude",
    "Longitude",
    "Coordinate Source",
    "Licensed Date",
    "License Expire Date",
    "Coverage Area",
  ];

  const rows = stations.map((s) =>
    [
      s.callsign,
      s.keeper,
      s.province,
      s.region,
      s.channelRaw,
      s.frequencyMhz ?? "",
      s.band,
      s.ctcssRaw,
      s.signalMode,
      s.linkedNetwork,
      s.status,
      s.locator,
      s.latitude ?? "",
      s.longitude ?? "",
      s.coordinateSource,
      s.licensedDateRaw,
      s.licenseExpireDateRaw,
      s.coverageArea,
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}
