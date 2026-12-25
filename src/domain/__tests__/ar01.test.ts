import fs from "fs";
import os from "os";
import path from "path";
import { PDFDocument } from "pdf-lib";
import { afterEach, describe, expect, it } from "vitest";
import {
  canUserViewApplication,
  createStationApplication,
  getStationApplicationByRef,
  listStationApplications,
  reviseStationApplicationByApplicant,
  updateStationApplicationReview,
  verifyApplicationDownloadToken,
} from "@/data/applications-repo";
import { ensureAssociationAssetsDataDir } from "@/data/data-dir";
import {
  updateUserByAdmin,
  upsertSocialUser,
} from "@/data/users-repo";
import { generateAr01Pdf } from "@/domain/ar01-pdf";
import { computeApplicationIntegrityHash } from "@/domain/ar01-integrity";
import { renderAr01Html } from "@/domain/ar01-html";
import { mergeApplicationsIntoStations } from "@/domain/ar01-map-merge";
import { applyPdpaLocationPrivacy } from "@/domain/location-privacy";
import { chooseZoomForRadiusKm, latLngToWorldPx } from "@/domain/osm-static-map";
import {
  AR01_CTCSS_TONE_OPTIONS,
  AR01_FREQUENCY_OPTIONS,
  isValidCtcssTone,
} from "@/domain/ar01-frequencies";
import {
  canApplicantEditApplication,
  computeLicenseExpiryIso,
  formatThaiBuddhistDate,
  isAssociationSectionLocked,
  isNbtcSectionLocked,
  toDateInputValue,
  validateAr01Payload,
  type Ar01FormPayload,
} from "@/domain/ar01-types";
import { latLngToMaidenhead } from "@/domain/maidenhead";
import {
  getAllThaiProvinces,
  lookupThaiPostalCode,
} from "@/data/thai-address";

const SAMPLE_PAYLOAD: Ar01FormPayload = {
  locationConsent: "agree",
  applicantName: "สมชาย วิทยุสมัครเล่น",
  applicantCallsign: "HS2JFW",
  applicantAddress: {
    addressLine: "123 ถ.สุขุมวิท",
    subdistrict: "แสนสุข",
    district: "เมืองชลบุรี",
    province: "ชลบุรี",
    postalCode: "20130",
  },
  homePhone: "038-123456",
  mobilePhone: "081-2345678",
  email: "hs2jfw@example.com",
  stationProvince: "ชลบุรี",
  stationType: "allstarlink",
  reason: "new",
  frequencyBands: ["2m_144mhz"],
  expectedFrequency1: "145.7500 MHz",
  expectedFrequency2: "145.7625 MHz",
  latitude: "13.285500",
  longitude: "100.924500",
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
  txModel: "IC-2300-T",
  txPowerWatts: "10",
  rxBrand: "",
  rxModel: "",
  supportsFmNarrow: "yes",
  supportsCtcss: "yes",
  dtmfSupport: "hardware",
  sameTxRxAntenna: true,
  txAntenna: {
    pattern: "omni",
    description: "Diamond X-300 ติดตั้งบนทาวเวอร์",
    azimuthDeg: "0",
    gainDbd: "6.5",
    heightMeters: "15",
    feedlineType: "RG-8 / 10D-FB",
    feedlineLength: "20 เมตร",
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
    fullName: "สมชาย วิทยุสมัครเล่น",
    callsign: "HS2JFW",
    mobilePhone: "081-2345678",
  },
  coordinator2: {
    responseMinutes: 15,
    fullName: "สมหญิง ควบคุมข่าย",
    callsign: "E27ABC",
    mobilePhone: "089-8765432",
  },
  dtmfInstructions:
    "กด DTMF 0 เพื่อขอทราบสัญญาณเรียกขาน\nกด *3 ตามด้วยหมายเลขโหนด เพื่อเชื่อมต่อ\nกด *1 ตามด้วยหมายเลขโหนด เพื่อตัดการเชื่อมต่อ",
  submittedDateIso: "2026-12-23",
};

describe("AR-01 Domain, SQLite Repository, and 6-page PDF Generator", () => {
  const origDataDir = process.env.DATA_DIR;
  let tempDir = "";

  afterEach(() => {
    if (origDataDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = origDataDir;
    if (tempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // ignore Windows file lock cleanup
      }
      tempDir = "";
    }
  });

  it("converts Bangkok coordinates to 6-character IARU Grid Locator OK03GS", () => {
    expect(latLngToMaidenhead(13.7563, 100.5018)).toBe("OK03GS");
  });

  it("provides all 77 Thai provinces, postal code lookup, and 16 V74-V89 channels", () => {
    expect(getAllThaiProvinces()).toHaveLength(77);
    const matches = lookupThaiPostalCode("20130");
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.some((m) => m.province === "ชลบุรี" && m.subdistrict === "แสนสุข")).toBe(true);
    expect(AR01_FREQUENCY_OPTIONS).toHaveLength(16);
    expect(AR01_FREQUENCY_OPTIONS[0].value).toBe("145.5500 MHz (V74 Digital)");
    expect(AR01_FREQUENCY_OPTIONS[15].value).toBe("146.2750 MHz (V89 Analog)");
    expect(AR01_CTCSS_TONE_OPTIONS).toEqual([
      "67.0 Hz",
      "71.9 Hz",
      "77.0 Hz",
      "82.5 Hz",
      "88.5 Hz",
      "94.8 Hz",
      "103.5 Hz",
      "110.9 Hz",
      "118.8 Hz",
    ]);
    expect(isValidCtcssTone("")).toBe(true);
    expect(isValidCtcssTone("77.0 Hz")).toBe(true);
    expect(isValidCtcssTone("123.0 Hz")).toBe(false);
  });

  it("formats Thai Buddhist dates and computes 2-year license expiry", () => {
    expect(formatThaiBuddhistDate("2026-12-24")).toBe("24 ธันวาคม 2569");
    expect(formatThaiBuddhistDate("23 ธันวาคม 2569")).toBe("23 ธันวาคม 2569");
    expect(toDateInputValue("2026-12-24")).toBe("2026-12-24");
    expect(toDateInputValue("23 ธันวาคม 2569")).toBe("");
    expect(computeLicenseExpiryIso("2026-12-24", 2)).toBe("2028-12-23");
    expect(computeLicenseExpiryIso("2026-01-01", 2)).toBe("2027-12-31");
  });

  it("validates AR-01 payload and rejects missing required fields", () => {
    const valid = validateAr01Payload(SAMPLE_PAYLOAD);
    expect(valid.ok).toBe(true);

    const invalid = validateAr01Payload({
      ...SAMPLE_PAYLOAD,
      applicantCallsign: "",
    });
    expect(invalid.ok).toBe(false);
  });

  it("persists to SQLite, verifies download token, updates review, and generates a 6-page Thai PDF", async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gatewaymap-ar01-"));
    process.env.DATA_DIR = tempDir;

    const tinyPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const { record, downloadToken } = createStationApplication({
      ...SAMPLE_PAYLOAD,
      applicantSignatureDataUrl: tinyPngDataUrl,
    });
    expect(record.referenceCode).toMatch(/^AR01-/);
    expect(computeApplicationIntegrityHash(record)).toMatch(/^[A-F0-9]{16}$/);

    const fetched = getStationApplicationByRef(record.referenceCode);
    expect(fetched).not.toBeNull();
    expect(verifyApplicationDownloadToken(fetched!.tokenHash, downloadToken)).toBe(true);
    expect(verifyApplicationDownloadToken(fetched!.tokenHash, "wrong-token")).toBe(false);

    // Attach a real 1x1 PNG signature & association stamp and verify PDF generation embeds them
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    const assetsDir = ensureAssociationAssetsDataDir();
    fs.writeFileSync(path.join(assetsDir, "test-sig.png"), tinyPng);
    fs.writeFileSync(path.join(assetsDir, "test-stamp.png"), tinyPng);

    const updated = updateStationApplicationReview(record.referenceCode, {
      status: "association_approved",
      adminNote: "เอกสารครบถ้วน",
      association: {
        associationName: "สมาคมนักวิทยุสมัครเล่นแห่งประเทศไทยฯ",
        opinion: "เห็นควรอนุญาต",
        signerName: "นายกสมาคมฯ",
        signedDate: "2026-12-24",
        signerSignatureFile: "test-sig.png",
        associationStampFile: "test-stamp.png",
      },
    });
    expect(updated?.status).toBe("association_approved");
    expect(updated?.association.opinion).toBe("เห็นควรอนุญาต");
    expect(listStationApplications().length).toBe(1);

    // Test self-provisioned Social Login -> starts as applicant -> promoted to Control Association
    const lineUser = upsertSocialUser({
      provider: "line",
      providerId: "U1234567890",
      name: "สมาคมชลบุรี",
      email: "chonburi@ham.example",
    });
    expect(lineUser.role).toBe("applicant");

    const promoted = updateUserByAdmin(lineUser.id, {
      role: "control_association",
      assignedProvinces: ["ชลบุรี"],
      associationName: "สมาคมวิทยุสมัครเล่นจังหวัดชลบุรี",
    })!;
    expect(promoted.role).toBe("control_association");
    expect(
      canUserViewApplication(
        {
          id: promoted.id,
          email: promoted.email,
          name: promoted.name,
          callsign: promoted.callsign,
          role: promoted.role,
          assignedProvinces: promoted.assignedProvinces,
          associationName: promoted.associationName,
          associationEmail: promoted.associationEmail,
        },
        updated!,
      ),
    ).toBe(true);

    // Verify HTML includes Audit Trail in footer, QR code container, applicant signature, and OSM map overlay
    const mockOsmMap = {
      width: 580,
      height: 300,
      zoom: chooseZoomForRadiusKm(13.2855, 20, 580, 300),
      topLeftWorldX: latLngToWorldPx(13.2855, 100.9245, 9).x - 290,
      topLeftWorldY: latLngToWorldPx(13.2855, 100.9245, 9).y - 150,
      centerPxX: 290,
      centerPxY: 150,
      metersPerPixel: 300,
      tiles: [{ x: 0, y: 0, leftPx: 0, topPx: 0, dataUri: tinyPngDataUrl }],
    };
    const renderedHtml = renderAr01Html(updated!, {
      events: [],
      qrSvg: "<svg>QR</svg>",
      integrityHash: computeApplicationIntegrityHash(updated!),
      osmMap: mockOsmMap,
    });
    expect(renderedHtml).toContain("Audit Trail:");
    expect(renderedHtml).toContain("QR ตรวจสอบย้อนกลับ");
    expect(renderedHtml).toContain(tinyPngDataUrl);
    expect(renderedHtml).toContain("OpenStreetMap contributors");
    expect(renderedHtml).toContain("<div>เอกสารเลขที่ .................................</div>");

    const pdfBytes = await generateAr01Pdf(updated!);
    expect(pdfBytes.length).toBeGreaterThan(15_000);
    const parsedPdf = await PDFDocument.load(pdfBytes);
    expect(parsedPdf.getPageCount()).toBe(7);

    // Lock rules: once association_approved, Association is locked & Applicant cannot edit
    expect(isAssociationSectionLocked("submitted")).toBe(false);
    expect(isAssociationSectionLocked("association_approved")).toBe(true);
    expect(canApplicantEditApplication("submitted")).toBe(false);
    expect(canApplicantEditApplication("association_approved")).toBe(false);
    expect(isNbtcSectionLocked("association_approved")).toBe(false);
    expect(isNbtcSectionLocked("license_issued")).toBe(true);

    // NBTC requests revision -> Applicant can edit -> Resubmits directly back to association_approved
    const returned = updateStationApplicationReview(record.referenceCode, {
      status: "nbtc_revision_requested",
      adminNote: "กรุณาแก้ไขกำลังส่ง",
    })!;
    expect(canApplicantEditApplication(returned.status)).toBe(true);
    expect(isAssociationSectionLocked(returned.status)).toBe(true);
    expect(isNbtcSectionLocked(returned.status)).toBe(true);

    const revised = reviseStationApplicationByApplicant(record.referenceCode, {
      ...SAMPLE_PAYLOAD,
      txPowerWatts: "5",
      stationProvince: "เชียงใหม่", // should stay locked to ชลบุรี
    })!;
    expect(revised.status).toBe("association_approved");
    expect(revised.payload.txPowerWatts).toBe("5");
    expect(revised.payload.stationProvince).toBe("ชลบุรี");
    expect(revised.association.opinion).toBe("เห็นควรอนุญาต");

    // Verify AR-01 map merge: association_approved shows E25?? + keeper, respects PDPA consent, and enriches on license_issued
    const mergedPending = mergeApplicationsIntoStations([], [revised]);
    expect(mergedPending).toHaveLength(1);
    expect(mergedPending[0].callsign).toBe("E25??");
    expect(mergedPending[0].keeper).toBe("HS2JFW");
    expect(mergedPending[0].latitude).toBeCloseTo(13.2855, 3);
    expect(mergedPending[0].application?.isPendingLicense).toBe(true);

    const hiddenLocationApp = {
      ...revised,
      referenceCode: "AR01-2569-9999-HIDE",
      payload: {
        ...revised.payload,
        applicantCallsign: "E27HIDE",
        locationConsent: "disagree" as const,
      },
    };
    const mergedWithHidden = mergeApplicationsIntoStations([], [hiddenLocationApp]);
    expect(mergedWithHidden).toHaveLength(1);
    expect(mergedWithHidden[0].latitude).toBeNull();
    expect(mergedWithHidden[0].longitude).toBeNull();

    // Deduplicate when licensed callsign is already present in Google Sheet
    const licensedApp = {
      ...revised,
      status: "license_issued" as const,
      license: {
        licenseNumber: "NBTC-001",
        stationCallsign: "E25TEST",
        assignedFrequency: "145.7500 MHz (V80 Analog)",
        ctcssTone: "77.0 Hz",
        licensedDate: "2026-12-25",
        licenseExpireDate: "2028-12-24",
        fileName: "",
        originalFileName: "",
        mimeType: "application/pdf",
        issuedBy: "NBTC",
        issuedAt: "2026-12-25T00:00:00Z",
        lastEmailSentAt: "",
        lastEmailRecipients: [],
      },
    };
    const mergedLicensed = mergeApplicationsIntoStations([], [licensedApp]);
    expect(mergedLicensed[0].callsign).toBe("E25TEST");
    const deduped = mergeApplicationsIntoStations(mergedLicensed, [licensedApp]);
    expect(deduped).toHaveLength(1);

    // Verify PDPA map display keeps exact center, assigns deterministic varied radius, & preserves propagation tiers
    expect(mergedPending[0].propagationTiers?.length).toBeGreaterThan(0);
    const maskedA = applyPdpaLocationPrivacy(mergedPending, 4.5);
    const maskedB = applyPdpaLocationPrivacy(mergedPending, 4.5);
    expect(maskedA[0].locationMasked).toBe(true);
    expect(maskedA[0].latitude).toBe(mergedPending[0].latitude);
    expect(maskedA[0].longitude).toBe(mergedPending[0].longitude);
    expect(maskedA[0].privacyRadiusKm).toBe(maskedB[0].privacyRadiusKm);
    expect(maskedA[0].privacyRadiusKm).toBeGreaterThanOrEqual(2.9);
    expect(maskedA[0].privacyRadiusKm).toBeLessThanOrEqual(6.8);
    expect(maskedA[0].propagationTiers?.length).toBeGreaterThan(0);
  });
});
