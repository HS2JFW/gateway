import crypto from "crypto";
import fs from "fs";
import path from "path";
import { ensureDataDir, getDataDir } from "./data-dir";

export type ToggleableColumnKey =
  | "keeper"
  | "province"
  | "channel"
  | "ctcssTone"
  | "mode"
  | "status"
  | "locator"
  | "latitude"
  | "longitude"
  | "licensedDate"
  | "licenseExpireDate"
  | "coverageArea";

export type PublicColumnsConfig = Record<ToggleableColumnKey, boolean>;

export type DefaultBasemapSetting =
  | "auto"
  | "osm"
  | "osm-dark"
  | "openfreemap"
  | "topo"
  | "satellite";

export interface PublicSiteConfig {
  site: {
    title: string;
    subtitle: string;
    reportIssueUrl: string;
  };
  map: {
    defaultBasemap: DefaultBasemapSetting;
    defaultCenterLat: number;
    defaultCenterLng: number;
    defaultZoom: number;
    networkColors: Record<string, string>;
  };
  publicColumns: PublicColumnsConfig;
}

export interface StoredSystemConfig extends PublicSiteConfig {
  sheets: {
    spreadsheetId: string;
    range: string;
    useMockData: boolean;
    serviceAccountEmail: string;
    encryptedServiceAccountJson: string | null;
  };
  cache: {
    ttlSeconds: number;
    mismatchThresholdKm: number;
  };
  updatedAt: string | null;
}

export interface AdminSafeConfigView extends PublicSiteConfig {
  sheets: {
    spreadsheetId: string;
    range: string;
    useMockData: boolean;
    serviceAccountEmail: string;
    hasServiceAccount: boolean;
    serviceAccountSource: "admin" | "env" | "none";
  };
  cache: {
    ttlSeconds: number;
    mismatchThresholdKm: number;
  };
  updatedAt: string | null;
}

export const DEFAULT_PUBLIC_COLUMNS: PublicColumnsConfig = {
  keeper: true,
  province: true,
  channel: true,
  ctcssTone: true,
  mode: true,
  status: true,
  locator: true,
  latitude: true,
  longitude: true,
  licensedDate: true,
  licenseExpireDate: true,
  coverageArea: true,
};

function getEncryptionKey(): Buffer {
  const secret =
    process.env.ADMIN_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "gatewaymap-dev-fallback-key";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

export function decryptSecret(payload: string): string | null {
  try {
    const parts = payload.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB64, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

function getConfigFilePath(): string {
  return path.join(getDataDir(), "config.json");
}

function getDefaultConfig(): StoredSystemConfig {
  const envTtl = Number(process.env.GATEWAY_CACHE_TTL_SECONDS);
  return {
    site: {
      title: "GatewayMap",
      subtitle: "สถานีเชื่อมโยงโครงข่ายวิทยุสมัครเล่นประเทศไทย",
      reportIssueUrl: "",
    },
    map: {
      defaultBasemap: "auto",
      defaultCenterLat: 13.7563,
      defaultCenterLng: 100.9925,
      defaultZoom: 5.4,
      networkColors: {},
    },
    publicColumns: { ...DEFAULT_PUBLIC_COLUMNS },
    sheets: {
      spreadsheetId: process.env.GOOGLE_SHEET_ID?.trim() || "",
      range: process.env.GOOGLE_SHEET_RANGE?.trim() || "A:O",
      useMockData: process.env.USE_MOCK_DATA === "true",
      serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || "",
      encryptedServiceAccountJson: null,
    },
    cache: {
      ttlSeconds: Number.isFinite(envTtl) && envTtl >= 10 ? envTtl : 300,
      mismatchThresholdKm: 100,
    },
    updatedAt: null,
  };
}

function readPersistedConfig(): Partial<StoredSystemConfig> | null {
  const filePath = getConfigFilePath();
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as Partial<StoredSystemConfig>;
  } catch (error) {
    console.error("[GatewayMap] Failed to read config.json:", error);
    return null;
  }
}

export function getEffectiveConfig(): StoredSystemConfig {
  const defaults = getDefaultConfig();
  const saved = readPersistedConfig();
  if (!saved) return defaults;

  return {
    site: {
      ...defaults.site,
      ...(saved.site ?? {}),
    },
    map: {
      ...defaults.map,
      ...(saved.map ?? {}),
      networkColors: {
        ...defaults.map.networkColors,
        ...(saved.map?.networkColors ?? {}),
      },
    },
    publicColumns: {
      ...defaults.publicColumns,
      ...(saved.publicColumns ?? {}),
    },
    sheets: {
      ...defaults.sheets,
      ...(saved.sheets ?? {}),
    },
    cache: {
      ...defaults.cache,
      ...(saved.cache ?? {}),
    },
    updatedAt: saved.updatedAt ?? null,
  };
}

export function getPublicSiteConfig(): PublicSiteConfig {
  const cfg = getEffectiveConfig();
  return {
    site: cfg.site,
    map: cfg.map,
    publicColumns: cfg.publicColumns,
  };
}

export function getServiceAccountCredentialsFromConfig(): {
  credentials: { client_email: string; private_key: string } | null;
  source: "admin" | "env" | "none";
} {
  const cfg = getEffectiveConfig();

  // 1. Admin-saved encrypted Service Account JSON takes precedence
  if (cfg.sheets.encryptedServiceAccountJson) {
    const decrypted = decryptSecret(cfg.sheets.encryptedServiceAccountJson);
    if (decrypted) {
      try {
        const parsed = JSON.parse(decrypted) as {
          client_email?: string;
          private_key?: string;
        };
        if (parsed.client_email && parsed.private_key) {
          return {
            credentials: {
              client_email: parsed.client_email,
              private_key: parsed.private_key.replace(/\\n/g, "\n"),
            },
            source: "admin",
          };
        }
      } catch {
        // fall through to env
      }
    }
  }

  // 2. Fallback to Environment Variables
  const jsonEnv = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (jsonEnv) {
    try {
      const parsed = JSON.parse(jsonEnv) as {
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          credentials: {
            client_email: parsed.client_email,
            private_key: parsed.private_key.replace(/\\n/g, "\n"),
          },
          source: "env",
        };
      }
    } catch {
      // ignore invalid env json
    }
  }

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim();
  if (email && key) {
    return {
      credentials: {
        client_email: email,
        private_key: key.replace(/\\n/g, "\n"),
      },
      source: "env",
    };
  }

  return { credentials: null, source: "none" };
}

export function getAdminSafeConfigView(): AdminSafeConfigView {
  const cfg = getEffectiveConfig();
  const { credentials, source } = getServiceAccountCredentialsFromConfig();

  return {
    site: cfg.site,
    map: cfg.map,
    publicColumns: cfg.publicColumns,
    sheets: {
      spreadsheetId: cfg.sheets.spreadsheetId,
      range: cfg.sheets.range,
      useMockData: cfg.sheets.useMockData,
      serviceAccountEmail:
        credentials?.client_email || cfg.sheets.serviceAccountEmail || "",
      hasServiceAccount: Boolean(credentials),
      serviceAccountSource: source,
    },
    cache: cfg.cache,
    updatedAt: cfg.updatedAt,
  };
}

export interface AdminConfigUpdateInput {
  site?: Partial<PublicSiteConfig["site"]>;
  map?: Partial<PublicSiteConfig["map"]>;
  publicColumns?: Partial<PublicColumnsConfig>;
  sheets?: {
    spreadsheetId?: string;
    range?: string;
    useMockData?: boolean;
    serviceAccountJson?: string; // write-only raw JSON string
    clearServiceAccount?: boolean;
  };
  cache?: {
    ttlSeconds?: number;
    mismatchThresholdKm?: number;
  };
}

export function saveAdminConfig(input: AdminConfigUpdateInput): AdminSafeConfigView {
  const current = getEffectiveConfig();

  let encryptedServiceAccountJson = current.sheets.encryptedServiceAccountJson;
  let serviceAccountEmail = current.sheets.serviceAccountEmail;

  if (input.sheets?.clearServiceAccount) {
    encryptedServiceAccountJson = null;
    serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || "";
  } else if (input.sheets?.serviceAccountJson?.trim()) {
    const rawJson = input.sheets.serviceAccountJson.trim();
    let parsed: { client_email?: string; private_key?: string };
    try {
      parsed = JSON.parse(rawJson) as {
        client_email?: string;
        private_key?: string;
      };
    } catch {
      throw new Error("Service Account JSON ไม่ถูกต้อง (รูปแบบ JSON ผิดพลาด)");
    }
    if (!parsed.client_email || !parsed.private_key) {
      throw new Error(
        "Service Account JSON ต้องมีฟิลด์ client_email และ private_key",
      );
    }
    encryptedServiceAccountJson = encryptSecret(rawJson);
    serviceAccountEmail = parsed.client_email;
  }

  const nextTtl =
    input.cache?.ttlSeconds !== undefined
      ? Math.max(10, Math.min(86400, Math.round(Number(input.cache.ttlSeconds))))
      : current.cache.ttlSeconds;

  const nextThreshold =
    input.cache?.mismatchThresholdKm !== undefined
      ? Math.max(
          5,
          Math.min(2000, Math.round(Number(input.cache.mismatchThresholdKm))),
        )
      : current.cache.mismatchThresholdKm;

  const next: StoredSystemConfig = {
    site: {
      title: input.site?.title?.trim() || current.site.title,
      subtitle:
        input.site?.subtitle !== undefined
          ? input.site.subtitle.trim()
          : current.site.subtitle,
      reportIssueUrl:
        input.site?.reportIssueUrl !== undefined
          ? input.site.reportIssueUrl.trim()
          : current.site.reportIssueUrl,
    },
    map: {
      defaultBasemap: input.map?.defaultBasemap ?? current.map.defaultBasemap,
      defaultCenterLat:
        input.map?.defaultCenterLat !== undefined &&
        Number.isFinite(Number(input.map.defaultCenterLat))
          ? Number(input.map.defaultCenterLat)
          : current.map.defaultCenterLat,
      defaultCenterLng:
        input.map?.defaultCenterLng !== undefined &&
        Number.isFinite(Number(input.map.defaultCenterLng))
          ? Number(input.map.defaultCenterLng)
          : current.map.defaultCenterLng,
      defaultZoom:
        input.map?.defaultZoom !== undefined &&
        Number.isFinite(Number(input.map.defaultZoom))
          ? Number(input.map.defaultZoom)
          : current.map.defaultZoom,
      networkColors:
        input.map?.networkColors !== undefined
          ? input.map.networkColors
          : current.map.networkColors,
    },
    publicColumns: {
      ...current.publicColumns,
      ...(input.publicColumns ?? {}),
    },
    sheets: {
      spreadsheetId:
        input.sheets?.spreadsheetId !== undefined
          ? input.sheets.spreadsheetId.trim()
          : current.sheets.spreadsheetId,
      range:
        input.sheets?.range !== undefined
          ? input.sheets.range.trim() || "A:O"
          : current.sheets.range,
      useMockData:
        input.sheets?.useMockData !== undefined
          ? Boolean(input.sheets.useMockData)
          : current.sheets.useMockData,
      serviceAccountEmail,
      encryptedServiceAccountJson,
    },
    cache: {
      ttlSeconds: Number.isFinite(nextTtl) ? nextTtl : current.cache.ttlSeconds,
      mismatchThresholdKm: Number.isFinite(nextThreshold)
        ? nextThreshold
        : current.cache.mismatchThresholdKm,
    },
    updatedAt: new Date().toISOString(),
  };

  ensureDataDir();
  const filePath = getConfigFilePath();
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2) + "\n", "utf-8");
  fs.renameSync(tmpPath, filePath);

  return getAdminSafeConfigView();
}
