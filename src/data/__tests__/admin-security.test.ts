import { afterEach, describe, expect, it } from "vitest";
import {
  createAdminSessionToken,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from "@/data/admin-auth";
import {
  DEFAULT_PUBLIC_COLUMNS,
  decryptSecret,
  encryptSecret,
} from "@/data/config-store";
import { applyPublicColumnAllowlist } from "@/data/sheets-repository";
import { parseSheetValues } from "@/domain/parser";
import { MOCK_SHEET_VALUES } from "@/data/mock-stations";

describe("Admin Auth & Secret Encryption", () => {
  const origPassword = process.env.ADMIN_PASSWORD;
  const origSecret = process.env.ADMIN_SECRET;

  afterEach(() => {
    if (origPassword === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = origPassword;
    if (origSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = origSecret;
  });

  it("encrypts and decrypts Service Account JSON with AES-256-GCM", () => {
    process.env.ADMIN_SECRET = "test-secret-key-32-chars";
    const sample = JSON.stringify({
      client_email: "bot@project.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
    });

    const encrypted = encryptSecret(sample);
    expect(encrypted).not.toContain("PRIVATE KEY");
    expect(encrypted.split(".")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(sample);
  });

  it("fails closed when ADMIN_PASSWORD is not set and verifies valid sessions", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(verifyAdminPassword("anything")).toBe(false);

    process.env.ADMIN_PASSWORD = "L0cal#admin";
    process.env.ADMIN_SECRET = "session-signing-secret";
    expect(verifyAdminPassword("wrong")).toBe(false);
    expect(verifyAdminPassword("L0cal#admin")).toBe(true);

    const token = createAdminSessionToken();
    expect(verifyAdminSessionToken(token)).toBe(true);
    expect(verifyAdminSessionToken(`${token}tampered`)).toBe(false);
  });

  it("strips hidden columns server-side when toggled off in Public Allowlist", () => {
    const stations = parseSheetValues(MOCK_SHEET_VALUES);
    const filtered = applyPublicColumnAllowlist(stations, {
      ...DEFAULT_PUBLIC_COLUMNS,
      keeper: false,
      licensedDate: false,
      licenseExpireDate: false,
    });

    const first = filtered[0];
    expect(first.callsign).toBe("HS9SIC");
    expect(first.keeper).toBe("-");
    expect(first.licensedDateRaw).toBe("-");
    expect(first.licenseExpireDateRaw).toBe("-");
    expect(first.province).toBe("ตรัง");
  });
});
