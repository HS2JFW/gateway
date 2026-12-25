import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createFeedbackItem,
  deleteFeedbackItem,
  listFeedbackItems,
  updateFeedbackItem,
} from "../feedback-repo";
import {
  listNotificationsForUser,
  markNotificationsReadForUser,
  notifyAdmins,
  notifyApplicantInApp,
} from "../notifications-repo";
import type { SessionUser } from "../session";
import { createStationApplication } from "../applications-repo";
import type { Ar01FormPayload } from "@/domain/ar01-types";

const ADMIN_USER: SessionUser = {
  id: "env-admin",
  email: "",
  name: "Administrator",
  callsign: "",
  role: "admin",
  assignedProvinces: [],
  associationName: "",
  associationEmail: "",
};

const APPLICANT_USER: SessionUser = {
  id: 42,
  email: "hs2jfw@example.com",
  name: "สมชาย",
  callsign: "HS2JFW",
  role: "applicant",
  assignedProvinces: [],
  associationName: "",
  associationEmail: "",
};

const MIN_PAYLOAD: Ar01FormPayload = {
  locationConsent: "agree",
  applicantName: "สมชาย",
  applicantCallsign: "HS2JFW",
  applicantAddress: {
    addressLine: "1",
    subdistrict: "แสนสุข",
    district: "เมืองชลบุรี",
    province: "ชลบุรี",
    postalCode: "20130",
  },
  homePhone: "",
  mobilePhone: "081-0000000",
  email: "hs2jfw@example.com",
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
    fullName: "สมชาย",
    callsign: "HS2JFW",
    mobilePhone: "081-0000000",
  },
  coordinator2: {
    responseMinutes: null,
    fullName: "",
    callsign: "",
    mobilePhone: "",
  },
  dtmfInstructions: "DTMF 0",
  submittedDateIso: "2026-12-25",
};

describe("Feedback & Notifications Repositories", () => {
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

  it("creates, updates, lists, and deletes feedback items", () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gatewaymap-fb-"));
    process.env.DATA_DIR = tempDir;

    const created = createFeedbackItem({
      category: "feature",
      subject: "เพิ่มโหมดค้นหาความถี่",
      message: "อยากให้กรองตามช่อง V74-V89 ได้",
      reporterCallsign: "hs2jfw",
      pagePath: "/",
    });
    expect(created.status).toBe("new");
    expect(created.reporterCallsign).toBe("HS2JFW");
    expect(listFeedbackItems()).toHaveLength(1);

    const updated = updateFeedbackItem(created.id, {
      status: "resolved",
      adminNote: "ดำเนินการแล้ว",
    });
    expect(updated?.status).toBe("resolved");
    expect(updated?.adminNote).toBe("ดำเนินการแล้ว");

    expect(deleteFeedbackItem(created.id)).toBe(true);
    expect(listFeedbackItems()).toHaveLength(0);
  });

  it("creates and marks notifications read for admins and applicants", () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gatewaymap-notif-"));
    process.env.DATA_DIR = tempDir;

    notifyAdmins("Feedback ใหม่", "ทดสอบ", "/admin", "feedback");
    const adminNotifs = listNotificationsForUser(ADMIN_USER);
    expect(adminNotifs.unreadCount).toBe(1);
    expect(adminNotifs.items[0].title).toBe("Feedback ใหม่");

    markNotificationsReadForUser(ADMIN_USER);
    expect(listNotificationsForUser(ADMIN_USER).unreadCount).toBe(0);

    const { record } = createStationApplication(MIN_PAYLOAD, 42);
    notifyApplicantInApp(
      record,
      "ออกใบอนุญาตแล้ว",
      "ทดสอบ",
      "/my-applications",
      "license",
    );
    const appNotifs = listNotificationsForUser(APPLICANT_USER);
    expect(appNotifs.unreadCount).toBe(1);
    expect(appNotifs.items[0].title).toBe("ออกใบอนุญาตแล้ว");
  });
});
