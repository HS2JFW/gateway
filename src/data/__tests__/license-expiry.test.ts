import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  evaluateLicenseExpiry,
  parseLicenseDateToIso,
} from "@/domain/license-expiry";
import {
  createStationApplication,
  updateStationApplicationReview,
} from "../applications-repo";
import { runLicenseExpiryCheck } from "../license-expiry-service";
import { listNotificationsForUser } from "../notifications-repo";
import type { SessionUser } from "../session";
import type { Ar01FormPayload } from "@/domain/ar01-types";

const APPLICANT: SessionUser = {
  id: 77,
  email: "renew@example.com",
  name: "ผู้ขอต่ออายุ",
  callsign: "HS2REN",
  role: "applicant",
  assignedProvinces: [],
  associationName: "",
  associationEmail: "",
};

const PAYLOAD: Ar01FormPayload = {
  locationConsent: "agree",
  applicantName: "ผู้ขอต่ออายุ",
  applicantCallsign: "HS2REN",
  applicantAddress: {
    addressLine: "1",
    subdistrict: "แสนสุข",
    district: "เมืองชลบุรี",
    province: "ชลบุรี",
    postalCode: "20130",
  },
  homePhone: "",
  mobilePhone: "081-1111111",
  email: "renew@example.com",
  stationProvince: "ชลบุรี",
  stationType: "echolink",
  reason: "new",
  frequencyBands: ["2m_144mhz"],
  expectedFrequency1: "145.7500 MHz (V80 Analog)",
  expectedFrequency2: "",
  latitude: "13.2855",
  longitude: "100.9245",
  gridLocator: "OK03LG",
  sameAddressAsApplicant: true,
  stationAddress: {
    addressLine: "",
    subdistrict: "",
    district: "",
    province: "",
    postalCode: "",
  },
  sameTxRxTransceiver: true,
  txBrand: "ICOM",
  txModel: "IC-2300",
  txPowerWatts: "10",
  rxBrand: "",
  rxModel: "",
  supportsFmNarrow: "yes",
  supportsCtcss: "yes",
  dtmfSupport: "hardware",
  sameTxRxAntenna: true,
  txAntenna: {
    pattern: "omni",
    description: "",
    azimuthDeg: "0",
    gainDbd: "6",
    heightMeters: "12",
    feedlineType: "RG-8",
    feedlineLength: "15",
  },
  rxAntenna: {
    pattern: "",
    description: "",
    azimuthDeg: "",
    gainDbd: "",
    heightMeters: "",
    feedlineType: "",
    feedlineLength: "",
  },
  coordinator1: {
    responseMinutes: 10,
    fullName: "ผู้ขอต่ออายุ",
    callsign: "HS2REN",
    mobilePhone: "081-1111111",
  },
  coordinator2: {
    responseMinutes: null,
    fullName: "",
    callsign: "",
    mobilePhone: "",
  },
  dtmfInstructions: "DTMF 0",
  submittedDateIso: "2025-01-01",
};

describe("License Expiry Evaluation & Idempotent Reminder Service", () => {
  const origDataDir = process.env.DATA_DIR;
  let tempDir = "";

  afterEach(() => {
    if (origDataDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = origDataDir;
    if (tempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // ignore Windows lock
      }
      tempDir = "";
    }
  });

  it("parses ISO, Thai Buddhist text, and slash dates accurately", () => {
    expect(parseLicenseDateToIso("2027-01-20")).toBe("2027-01-20");
    expect(parseLicenseDateToIso("12 มิถุนายน 2563")).toBe("2020-06-12");
    expect(parseLicenseDateToIso("13/6/2561")).toBe("2018-06-13");
  });

  it("evaluates 90d, 30d, 7d, and expired thresholds", () => {
    const now = Date.UTC(2026, 11, 25); // 2026-12-25
    expect(evaluateLicenseExpiry("2027-06-01", now).state).toBe("valid");
    expect(evaluateLicenseExpiry("2027-02-20", now).reminderTier).toBe("90d");
    expect(evaluateLicenseExpiry("2027-01-15", now).reminderTier).toBe("30d");
    expect(evaluateLicenseExpiry("2026-12-30", now).reminderTier).toBe("7d");
    expect(evaluateLicenseExpiry("2026-12-20", now).state).toBe("expired");
  });

  it("sends expiry reminders idempotently without duplicating the same tier", async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gatewaymap-exp-"));
    process.env.DATA_DIR = tempDir;

    const { record } = createStationApplication(PAYLOAD, 77);
    updateStationApplicationReview(record.referenceCode, {
      status: "license_issued",
      license: {
        licenseNumber: "NBTC-EXP-1",
        stationCallsign: "E25EXP",
        assignedFrequency: "145.7500 MHz (V80 Analog)",
        ctcssTone: "77.0 Hz",
        licensedDate: "2025-01-10",
        licenseExpireDate: "2027-01-10",
        fileName: "",
        originalFileName: "",
        mimeType: "application/pdf",
        issuedBy: "NBTC",
        issuedAt: "2025-01-10T00:00:00Z",
        lastEmailSentAt: "",
        lastEmailRecipients: [],
      },
    });

    const now = Date.UTC(2026, 11, 25); // 16 days before 2027-01-10 -> 30d tier
    const first = await runLicenseExpiryCheck(now);
    expect(first.checked).toBe(1);
    expect(first.triggered).toBe(1);
    expect(first.sent[0].tier).toBe("30d");

    // Applicant received in-app notification with 1-click renewal link
    const notifs = listNotificationsForUser(APPLICANT);
    expect(notifs.unreadCount).toBe(1);
    expect(notifs.items[0].linkUrl).toContain(`/apply?renew=${encodeURIComponent(record.referenceCode)}`);

    // Running again on the same day must NOT send a duplicate 30d reminder
    const second = await runLicenseExpiryCheck(now);
    expect(second.triggered).toBe(0);
  });
});
