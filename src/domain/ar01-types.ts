/**
 * Domain model for NBTC AR-01 (คท.0-566/00) Station Application.
 */

export type ApplicationStatus =
  | "submitted"
  | "association_approved"
  | "association_rejected"
  | "nbtc_revision_requested"
  | "license_issued"
  | "nbtc_rejected";

/**
 * Once the Control Association approves/forwards (or closes) an application,
 * Section 9–10 becomes strictly read-only.
 */
export function isAssociationSectionLocked(status: ApplicationStatus): boolean {
  return status !== "submitted";
}

/**
 * NBTC Officers can issue a license, request applicant revision, or reject
 * only while the application is awaiting NBTC review (`association_approved`).
 */
export function isNbtcSectionLocked(status: ApplicationStatus): boolean {
  return status !== "association_approved";
}

/**
 * Applicants cannot edit submitted/forwarded/issued applications.
 * Editing is unlocked ONLY when NBTC returns the application for revision.
 */
export function canApplicantEditApplication(status: ApplicationStatus): boolean {
  return status === "nbtc_revision_requested";
}

export interface StationLicenseInfo {
  licenseNumber: string;
  stationCallsign: string;
  assignedFrequency: string;
  ctcssTone: string;
  licensedDate: string;
  licenseExpireDate: string;
  fileName: string; // stored filename in /app/data/licenses/
  originalFileName: string;
  mimeType: string;
  issuedBy: string;
  issuedAt: string;
  lastEmailSentAt: string;
  lastEmailRecipients: string[];
}

export interface ApplicationEvent {
  id: number;
  referenceCode: string;
  actorName: string;
  actorRole: string;
  action: string;
  detail: string;
  createdAt: string;
}

export type LocationConsent = "agree" | "disagree";

export type StationTypeOption =
  | "echolink"
  | "allstarlink"
  | "dstar"
  | "dmr"
  | "wires"
  | "rf_repeater_link";

export type ApplicationReasonOption =
  | "new"
  | "renewal"
  | "relocate"
  | "change_frequency"
  | "cancel";

export type FrequencyBandOption = "10m_28mhz" | "2m_144mhz";

export type SupportYesNo = "yes" | "no";

export type DtmfSupportOption = "hardware" | "software" | "no";

export type AntennaPatternOption = "omni" | "semi_omni" | "directional";

export type ClosedownMinutesOption = 5 | 10 | 15 | 20 | 25 | 30;

export interface AddressBlock {
  addressLine: string;
  subdistrict: string; // ตำบล/แขวง
  district: string; // อำเภอ/เขต
  province: string; // จังหวัด
  postalCode: string; // รหัสไปรษณีย์
}

export interface AntennaSpec {
  pattern: AntennaPatternOption | "";
  description: string;
  azimuthDeg: string;
  gainDbd: string;
  heightMeters: string;
  feedlineType: string;
  feedlineLength: string;
}

export interface ClosedownCoordinator {
  responseMinutes: ClosedownMinutesOption | null;
  fullName: string;
  callsign: string;
  mobilePhone: string;
}

export interface Ar01FormPayload {
  // ส่วนที่ 1 การเก็บรักษาข้อมูล
  locationConsent: LocationConsent;

  // ส่วนที่ 2 ข้อมูลผู้ขอรับอนุญาต
  applicantName: string;
  applicantCallsign: string;
  applicantAddress: AddressBlock;
  homePhone: string;
  mobilePhone: string;
  email: string;

  // ส่วนที่ 3 ข้อมูลการให้บริการ
  stationProvince: string;
  stationType: StationTypeOption;
  reason: ApplicationReasonOption;
  frequencyBands: FrequencyBandOption[];
  expectedFrequency1: string;
  expectedFrequency2: string;

  // ส่วนที่ 4 ตำแหน่งที่ตั้งสถานี
  latitude: string;
  longitude: string;
  gridLocator: string;
  sameAddressAsApplicant: boolean;
  stationAddress: AddressBlock;

  // ส่วนที่ 5 ข้อมูลอุปกรณ์
  sameTxRxTransceiver: boolean;
  txBrand: string;
  txModel: string;
  txPowerWatts: string;
  rxBrand: string;
  rxModel: string;
  supportsFmNarrow: SupportYesNo;
  supportsCtcss: SupportYesNo;
  dtmfSupport: DtmfSupportOption;

  sameTxRxAntenna: boolean;
  txAntenna: AntennaSpec;
  rxAntenna: AntennaSpec;

  // ส่วนที่ 6 ผู้ประสานงานกรณีต้องการปิดการใช้งาน (Closedown)
  coordinator1: ClosedownCoordinator;
  coordinator2: ClosedownCoordinator;

  // ส่วนที่ 7 วิธีการใช้งานสถานีด้วย DTMF
  dtmfInstructions: string;

  // ส่วนที่ 8 รับรองเอกสาร
  submittedDateIso: string; // YYYY-MM-DD
  applicantSignatureDataUrl?: string; // optional base64 data:image/(png|jpeg|webp);base64,...
}

export interface Ar01AssociationSection {
  // ส่วนที่ 9 ส่วนของสมาคมวิทยุสมัครเล่น
  documentNumber: string;
  documentDate: string;
  associationName: string;
  receiverName: string;
  receivedDate: string;
  opinion: string;
  signerName: string;
  signerCallsign: string;
  signedDate: string;
  signerSignatureFile: string; // filename in /app/data/association-assets/
  associationStampFile: string; // filename in /app/data/association-assets/
  // ส่วนที่ 10 บันทึกข้อความ
  memo: string;
}

export interface StationApplicationRecord {
  id: number;
  referenceCode: string;
  applicantUserId: number | null;
  status: ApplicationStatus;
  payload: Ar01FormPayload;
  association: Ar01AssociationSection;
  license: StationLicenseInfo | null;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export const EMPTY_LICENSE_INFO: StationLicenseInfo = {
  licenseNumber: "",
  stationCallsign: "",
  assignedFrequency: "",
  ctcssTone: "",
  licensedDate: "",
  licenseExpireDate: "",
  fileName: "",
  originalFileName: "",
  mimeType: "",
  issuedBy: "",
  issuedAt: "",
  lastEmailSentAt: "",
  lastEmailRecipients: [],
};

export const EMPTY_ASSOCIATION_SECTION: Ar01AssociationSection = {
  documentNumber: "",
  documentDate: "",
  associationName: "",
  receiverName: "",
  receivedDate: "",
  opinion: "",
  signerName: "",
  signerCallsign: "",
  signedDate: "",
  signerSignatureFile: "",
  associationStampFile: "",
  memo: "",
};

export const STATION_TYPE_LABELS: Record<StationTypeOption, string> = {
  echolink: "Simplex Analog Voice Gateway — EchoLink",
  allstarlink: "Simplex Analog Voice Gateway — AllStarLink",
  dstar: "Simplex Digital Voice Gateway — D-STAR",
  dmr: "Simplex Digital Voice Gateway — DMR",
  wires: "Simplex Digital Voice Gateway — WIRES",
  rf_repeater_link: "สถานีทวนสัญญาณเชื่อมโยงผ่านอินเทอร์เน็ต (RF Repeater Link)",
};

export const APPLICATION_REASON_LABELS: Record<ApplicationReasonOption, string> =
  {
    new: "ขออนุญาตใหม่",
    renewal: "ขออนุญาต กรณีใบอนุญาตเดิมหมดอายุ",
    relocate: "ขอย้ายสถานที่ติดตั้ง",
    change_frequency: "ขอเปลี่ยนแปลงความถี่ใช้งาน",
    cancel: "แจ้งยกเลิกการใช้งาน",
  };

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: "รอสมาคมฯ ตรวจสอบ",
  association_approved: "สมาคมฯ อนุมัติแล้ว / รอ กสทช.",
  association_rejected: "สมาคมฯ ไม่อนุมัติ",
  nbtc_revision_requested: "กสทช. ส่งกลับให้แก้ไข",
  license_issued: "ออกใบอนุญาตแล้ว",
  nbtc_rejected: "กสทช. ไม่อนุมัติ",
};

const THAI_MONTHS_FULL = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

export function formatThaiBuddhistDate(isoDate: string | null | undefined): string {
  const raw = (isoDate ?? "").trim();
  if (!raw) return "";
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return raw;
  const yearBe = Number(m[1]) + 543;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const monthName = THAI_MONTHS_FULL[monthIdx] ?? m[2];
  return `${day} ${monthName} ${yearBe}`;
}

export function toDateInputValue(raw: string | null | undefined): string {
  const m = (raw ?? "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : "";
}

export function computeLicenseExpiryIso(
  licensedDateIso: string,
  validYears = 2,
): string {
  const m = licensedDateIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const year = Number(m[1]) + validYears;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, monthIdx, day - 1));
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  const da = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}

export function validateAr01Payload(
  input: unknown,
): { ok: true; data: Ar01FormPayload } | { ok: false; error: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "ข้อมูลแบบฟอร์มไม่ถูกต้อง" };
  }
  const p = input as Partial<Ar01FormPayload>;

  if (p.locationConsent !== "agree" && p.locationConsent !== "disagree") {
    return {
      ok: false,
      error: "ส่วนที่ 1: กรุณาเลือกความประสงค์เกี่ยวกับการแสดงตำแหน่งที่ตั้งสถานี",
    };
  }
  if (!p.applicantName?.trim()) {
    return { ok: false, error: "ส่วนที่ 2: กรุณากรอกชื่อ - นามสกุลผู้ขอรับอนุญาต" };
  }
  if (!p.applicantCallsign?.trim()) {
    return { ok: false, error: "ส่วนที่ 2: กรุณากรอกสัญญาณเรียกขาน (Call sign)" };
  }
  if (!p.mobilePhone?.trim()) {
    return { ok: false, error: "ส่วนที่ 2: กรุณากรอกหมายเลขโทรศัพท์เคลื่อนที่" };
  }
  if (!p.email?.trim() || !p.email.includes("@")) {
    return {
      ok: false,
      error: "ส่วนที่ 2: กรุณากรอก E-mail ที่ถูกต้อง (ใช้สำหรับรับสำเนาใบอนุญาต)",
    };
  }
  if (!p.stationProvince?.trim()) {
    return { ok: false, error: "ส่วนที่ 3: กรุณากรอกจังหวัดที่ตั้งของสถานี" };
  }
  if (!p.stationType || !(p.stationType in STATION_TYPE_LABELS)) {
    return { ok: false, error: "ส่วนที่ 3: กรุณาเลือกประเภทของสถานี" };
  }
  if (!p.reason || !(p.reason in APPLICATION_REASON_LABELS)) {
    return { ok: false, error: "ส่วนที่ 3: กรุณาเลือกเหตุผลที่ขอรับอนุญาต" };
  }
  if (!Array.isArray(p.frequencyBands) || p.frequencyBands.length === 0) {
    return { ok: false, error: "ส่วนที่ 3: กรุณาเลือกย่านความถี่ที่ขอรับอนุญาตอย่างน้อย 1 ย่าน" };
  }
  if (!p.latitude?.trim() || !p.longitude?.trim()) {
    return { ok: false, error: "ส่วนที่ 4: กรุณาระบุพิกัด Latitude และ Longitude" };
  }
  if (!p.coordinator1?.fullName?.trim() || !p.coordinator1?.mobilePhone?.trim()) {
    return {
      ok: false,
      error: "ส่วนที่ 6: กรุณากรอกข้อมูลผู้ประสานงานปิดสถานี (Closedown) คนที่ 1",
    };
  }

  const cleanAddr = (a?: Partial<AddressBlock>): AddressBlock => ({
    addressLine: (a?.addressLine ?? "").toString().trim(),
    subdistrict: (a?.subdistrict ?? "").toString().trim(),
    district: (a?.district ?? "").toString().trim(),
    province: (a?.province ?? "").toString().trim(),
    postalCode: (a?.postalCode ?? "").toString().trim(),
  });

  const cleanAntenna = (a?: Partial<AntennaSpec>): AntennaSpec => ({
    pattern:
      a?.pattern === "omni" ||
      a?.pattern === "semi_omni" ||
      a?.pattern === "directional"
        ? a.pattern
        : "",
    description: (a?.description ?? "").toString().trim(),
    azimuthDeg: (a?.azimuthDeg ?? "").toString().trim(),
    gainDbd: (a?.gainDbd ?? "").toString().trim(),
    heightMeters: (a?.heightMeters ?? "").toString().trim(),
    feedlineType: (a?.feedlineType ?? "").toString().trim(),
    feedlineLength: (a?.feedlineLength ?? "").toString().trim(),
  });

  const cleanCoord = (c?: Partial<ClosedownCoordinator>): ClosedownCoordinator => {
    const mins = Number(c?.responseMinutes);
    const validMins = [5, 10, 15, 20, 25, 30].includes(mins)
      ? (mins as ClosedownMinutesOption)
      : null;
    return {
      responseMinutes: validMins,
      fullName: (c?.fullName ?? "").toString().trim(),
      callsign: (c?.callsign ?? "").toString().trim().toUpperCase(),
      mobilePhone: (c?.mobilePhone ?? "").toString().trim(),
    };
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  let applicantSignatureDataUrl = "";
  if (typeof p.applicantSignatureDataUrl === "string" && p.applicantSignatureDataUrl.trim()) {
    const sig = p.applicantSignatureDataUrl.trim();
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(sig)) {
      return {
        ok: false,
        error: "รูปแบบไฟล์ลายเซ็นผู้ขอไม่ถูกต้อง (รองรับเฉพาะ PNG, JPG หรือ WebP)",
      };
    }
    if (sig.length > 2_800_000) {
      return {
        ok: false,
        error: "ไฟล์ลายเซ็นผู้ขอต้องมีขนาดไม่เกิน 2 MB",
      };
    }
    applicantSignatureDataUrl = sig;
  }

  return {
    ok: true,
    data: {
      locationConsent: p.locationConsent,
      applicantName: p.applicantName.trim(),
      applicantCallsign: p.applicantCallsign.trim().toUpperCase(),
      applicantAddress: cleanAddr(p.applicantAddress),
      homePhone: (p.homePhone ?? "").toString().trim(),
      mobilePhone: p.mobilePhone.trim(),
      email: (p.email ?? "").toString().trim(),
      stationProvince: p.stationProvince.trim(),
      stationType: p.stationType,
      reason: p.reason,
      frequencyBands: p.frequencyBands.filter(
        (b): b is FrequencyBandOption => b === "10m_28mhz" || b === "2m_144mhz",
      ),
      expectedFrequency1: (p.expectedFrequency1 ?? "").toString().trim(),
      expectedFrequency2: (p.expectedFrequency2 ?? "").toString().trim(),
      latitude: p.latitude.trim(),
      longitude: p.longitude.trim(),
      gridLocator: (p.gridLocator ?? "").toString().trim().toUpperCase(),
      sameAddressAsApplicant: Boolean(p.sameAddressAsApplicant),
      stationAddress: cleanAddr(p.stationAddress),
      sameTxRxTransceiver: Boolean(p.sameTxRxTransceiver),
      txBrand: (p.txBrand ?? "").toString().trim(),
      txModel: (p.txModel ?? "").toString().trim(),
      txPowerWatts: (p.txPowerWatts ?? "").toString().trim(),
      rxBrand: (p.rxBrand ?? "").toString().trim(),
      rxModel: (p.rxModel ?? "").toString().trim(),
      supportsFmNarrow: p.supportsFmNarrow === "no" ? "no" : "yes",
      supportsCtcss: p.supportsCtcss === "no" ? "no" : "yes",
      dtmfSupport:
        p.dtmfSupport === "hardware" ||
        p.dtmfSupport === "software" ||
        p.dtmfSupport === "no"
          ? p.dtmfSupport
          : "hardware",
      sameTxRxAntenna: Boolean(p.sameTxRxAntenna),
      txAntenna: cleanAntenna(p.txAntenna),
      rxAntenna: cleanAntenna(p.rxAntenna),
      coordinator1: cleanCoord(p.coordinator1),
      coordinator2: cleanCoord(p.coordinator2),
      dtmfInstructions: (p.dtmfInstructions ?? "").toString().trim(),
      submittedDateIso: (p.submittedDateIso ?? todayIso).toString().trim() || todayIso,
      ...(applicantSignatureDataUrl ? { applicantSignatureDataUrl } : {}),
    },
  };
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  submitted: "ยื่นแบบคำขอ AR-01",
  association_approved: "สมาคมฯ อนุมัติคำขอ",
  association_rejected: "สมาคมฯ ไม่อนุมัติ",
  association_signature_attached: "สมาคมฯ แนบลายเซ็นผู้ลงนาม",
  association_stamp_attached: "สมาคมฯ แนบตราประทับสมาคม",
  nbtc_revision_requested: "กสทช. ส่งกลับให้ผู้ขอแก้ไข",
  applicant_revised_for_nbtc: "ผู้ขอแก้ไขและส่งตรงกลับ กสทช.",
  license_issued: "กสทช. ออกใบอนุญาต",
  nbtc_rejected: "กสทช. ไม่อนุมัติ",
  email_association_sent: "ส่งอีเมลแจ้งสมาคมฯ",
  email_nbtc_sent: "ส่งอีเมลแจ้ง กสทช.",
  email_nbtc_revised_sent: "ส่งอีเมลแจ้ง กสทช. (ฉบับแก้ไข)",
  email_revision_sent: "ส่งอีเมลแจ้งผู้ขอแก้ไข",
  email_license_sent: "ส่งสำเนาใบอนุญาตทางอีเมล",
  email_license_resent: "ส่งสำเนาใบอนุญาตซ้ำ",
  email_reject_sent: "ส่งอีเมลแจ้งผล",
};

export function formatAuditShortTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
    timeZone: "Asia/Bangkok",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

export function sanitizeAuditDetailForPublic(detail: string): string {
  // Mask email addresses and phone numbers for PDPA compliance
  return detail
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[protected-email]")
    .replace(/\b0\d{1,2}[- ]?\d{3,4}[- ]?\d{3,4}\b/g, "[protected-phone]");
}

function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  const s = String(val);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function applicationsToCsv(records: StationApplicationRecord[]): string {
  const headers = [
    "Reference Code",
    "Status",
    "Submitted At",
    "Applicant Name",
    "Callsign",
    "Mobile",
    "Email",
    "Station Province",
    "Station Type",
    "Reason",
    "Frequency 1",
    "Frequency 2",
    "Latitude",
    "Longitude",
    "Grid Locator",
    "Location Consent",
    "TX Brand/Model",
    "TX Power (W)",
    "Coordinator 1",
    "Coordinator 1 Phone",
    "Admin Note",
  ];

  const rows = records.map((r) =>
    [
      r.referenceCode,
      APPLICATION_STATUS_LABELS[r.status],
      r.createdAt,
      r.payload.applicantName,
      r.payload.applicantCallsign,
      r.payload.mobilePhone,
      r.payload.email,
      r.payload.stationProvince,
      STATION_TYPE_LABELS[r.payload.stationType],
      APPLICATION_REASON_LABELS[r.payload.reason],
      r.payload.expectedFrequency1,
      r.payload.expectedFrequency2,
      r.payload.latitude,
      r.payload.longitude,
      r.payload.gridLocator,
      r.payload.locationConsent === "agree" ? "เห็นด้วย" : "ไม่เห็นด้วย/ปกปิด",
      `${r.payload.txBrand} ${r.payload.txModel}`.trim(),
      r.payload.txPowerWatts,
      `${r.payload.coordinator1.fullName} (${r.payload.coordinator1.callsign})`.trim(),
      r.payload.coordinator1.mobilePhone,
      r.adminNote,
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}
