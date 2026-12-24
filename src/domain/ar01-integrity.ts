import crypto from "crypto";
import type { StationApplicationRecord } from "./ar01-types";

/**
 * Deterministic 16-char uppercase SHA-256 integrity hash of key application fields.
 * Displayed on the AR-01 PDF footer, Page 5 QR block, and public /verify/[ref] page.
 */
export function computeApplicationIntegrityHash(
  record: StationApplicationRecord,
): string {
  const canonical = [
    record.referenceCode,
    record.payload.applicantCallsign,
    record.payload.stationProvince,
    record.payload.stationType,
    record.payload.expectedFrequency1,
    record.status,
    record.association.associationName,
    record.association.signedDate,
    record.license?.licenseNumber ?? "",
    record.license?.assignedFrequency ?? "",
  ].join("|");

  return crypto
    .createHash("sha256")
    .update(canonical)
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
}
