import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  DEFAULT_COLOR_THEME,
  isValidColorTheme,
  type ColorThemeId,
} from "@/domain/themes";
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
    defaultColorTheme: ColorThemeId;
  };
  map: {
    defaultBasemap: DefaultBasemapSetting;
    defaultCenterLat: number;
    defaultCenterLng: number;
    defaultZoom: number;
    networkColors: Record<string, string>;
    pdpaLocationPrivacy: boolean;
    pdpaBlurRadiusKm: number;
  };
  publicColumns: PublicColumnsConfig;
}

export interface StoredSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  encryptedPass: string | null;
  fromName: string;
  fromEmail: string;
  nbtcNotifyEmail: string;
  adminNotifyEmail: string;
}

export interface StoredOAuthConfig {
  publicBaseUrl: string;
  googleClientId: string;
  encryptedGoogleClientSecret: string | null;
  lineChannelId: string;
  encryptedLineChannelSecret: string | null;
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
    coChannelMinKm: number;
    adjacentChannelMinKm: number;
  };
  smtp: StoredSmtpConfig;
  oauth: StoredOAuthConfig;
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
    coChannelMinKm: number;
    adjacentChannelMinKm: number;
  };
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    hasPassword: boolean;
    fromName: string;
    fromEmail: string;
    nbtcNotifyEmail: string;
    adminNotifyEmail: string;
  };
  oauth: {
    publicBaseUrl: string;
    googleClientId: string;
    hasGoogleSecret: boolean;
    lineChannelId: string;
    hasLineSecret: boolean;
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
      defaultColorTheme: DEFAULT_COLOR_THEME,
    },
    map: {
      defaultBasemap: "auto",
      defaultCenterLat: 13.7563,
      defaultCenterLng: 100.9925,
      defaultZoom: 5.4,
      networkColors: {},
      pdpaLocationPrivacy: true,
      pdpaBlurRadiusKm: 4.5,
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
      coChannelMinKm: 80,
      adjacentChannelMinKm: 15,
    },
    smtp: {
      host: process.env.SMTP_HOST?.trim() || "",
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === "true",
      user: process.env.SMTP_USER?.trim() || "",
      encryptedPass: null,
      fromName: process.env.SMTP_FROM_NAME?.trim() || "GatewayMap",
      fromEmail: process.env.SMTP_FROM_EMAIL?.trim() || "",
      nbtcNotifyEmail: process.env.NBTC_NOTIFY_EMAIL?.trim() || "",
      adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL?.trim() || "",
    },
    oauth: {
      publicBaseUrl:
        process.env.PUBLIC_BASE_URL?.trim() || "https://gateway.myham.club",
      googleClientId: process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || "",
      encryptedGoogleClientSecret: null,
      lineChannelId: process.env.LINE_LOGIN_CHANNEL_ID?.trim() || "",
      encryptedLineChannelSecret: null,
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
    smtp: {
      ...defaults.smtp,
      ...(saved.smtp ?? {}),
    },
    oauth: {
      ...defaults.oauth,
      ...(saved.oauth ?? {}),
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
    smtp: {
      host: cfg.smtp.host,
      port: cfg.smtp.port,
      secure: cfg.smtp.secure,
      user: cfg.smtp.user,
      hasPassword: Boolean(
        cfg.smtp.encryptedPass || process.env.SMTP_PASS?.trim(),
      ),
      fromName: cfg.smtp.fromName,
      fromEmail: cfg.smtp.fromEmail,
      nbtcNotifyEmail: cfg.smtp.nbtcNotifyEmail,
      adminNotifyEmail: cfg.smtp.adminNotifyEmail,
    },
    oauth: {
      publicBaseUrl: cfg.oauth.publicBaseUrl,
      googleClientId: cfg.oauth.googleClientId,
      hasGoogleSecret: Boolean(
        cfg.oauth.encryptedGoogleClientSecret ||
          process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim(),
      ),
      lineChannelId: cfg.oauth.lineChannelId,
      hasLineSecret: Boolean(
        cfg.oauth.encryptedLineChannelSecret ||
          process.env.LINE_LOGIN_CHANNEL_SECRET?.trim(),
      ),
    },
    updatedAt: cfg.updatedAt,
  };
}

export function getDecryptedSmtpConfig(): {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  nbtcNotifyEmail: string;
  adminNotifyEmail: string;
} {
  const cfg = getEffectiveConfig();
  const pass =
    (cfg.smtp.encryptedPass ? decryptSecret(cfg.smtp.encryptedPass) : null) ||
    process.env.SMTP_PASS?.trim() ||
    "";
  return {
    host: cfg.smtp.host,
    port: cfg.smtp.port,
    secure: cfg.smtp.secure,
    user: cfg.smtp.user,
    pass,
    fromName: cfg.smtp.fromName || "GatewayMap",
    fromEmail: cfg.smtp.fromEmail || cfg.smtp.user,
    nbtcNotifyEmail: cfg.smtp.nbtcNotifyEmail,
    adminNotifyEmail: cfg.smtp.adminNotifyEmail,
  };
}

export function getDecryptedOAuthConfig(): {
  publicBaseUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  lineChannelId: string;
  lineChannelSecret: string;
} {
  const cfg = getEffectiveConfig();
  return {
    publicBaseUrl: (cfg.oauth.publicBaseUrl || "https://gateway.myham.club").replace(
      /\/+$/,
      "",
    ),
    googleClientId: cfg.oauth.googleClientId,
    googleClientSecret:
      (cfg.oauth.encryptedGoogleClientSecret
        ? decryptSecret(cfg.oauth.encryptedGoogleClientSecret)
        : null) ||
      process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() ||
      "",
    lineChannelId: cfg.oauth.lineChannelId,
    lineChannelSecret:
      (cfg.oauth.encryptedLineChannelSecret
        ? decryptSecret(cfg.oauth.encryptedLineChannelSecret)
        : null) ||
      process.env.LINE_LOGIN_CHANNEL_SECRET?.trim() ||
      "",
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
    coChannelMinKm?: number;
    adjacentChannelMinKm?: number;
  };
  smtp?: {
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    password?: string; // write-only
    clearPassword?: boolean;
    fromName?: string;
    fromEmail?: string;
    nbtcNotifyEmail?: string;
    adminNotifyEmail?: string;
  };
  oauth?: {
    publicBaseUrl?: string;
    googleClientId?: string;
    googleClientSecret?: string; // write-only
    clearGoogleSecret?: boolean;
    lineChannelId?: string;
    lineChannelSecret?: string; // write-only
    clearLineSecret?: boolean;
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

  const nextCoChannel =
    input.cache?.coChannelMinKm !== undefined
      ? Math.max(5, Math.min(500, Math.round(Number(input.cache.coChannelMinKm))))
      : current.cache.coChannelMinKm;

  const nextAdjacent =
    input.cache?.adjacentChannelMinKm !== undefined
      ? Math.max(1, Math.min(200, Math.round(Number(input.cache.adjacentChannelMinKm))))
      : current.cache.adjacentChannelMinKm;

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
      defaultColorTheme:
        input.site?.defaultColorTheme !== undefined &&
        isValidColorTheme(input.site.defaultColorTheme)
          ? input.site.defaultColorTheme
          : current.site.defaultColorTheme,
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
      pdpaLocationPrivacy:
        input.map?.pdpaLocationPrivacy !== undefined
          ? Boolean(input.map.pdpaLocationPrivacy)
          : current.map.pdpaLocationPrivacy,
      pdpaBlurRadiusKm:
        input.map?.pdpaBlurRadiusKm !== undefined &&
        Number.isFinite(Number(input.map.pdpaBlurRadiusKm))
          ? Math.max(2, Math.min(25, Number(input.map.pdpaBlurRadiusKm)))
          : current.map.pdpaBlurRadiusKm,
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
      coChannelMinKm: Number.isFinite(nextCoChannel)
        ? nextCoChannel
        : current.cache.coChannelMinKm,
      adjacentChannelMinKm: Number.isFinite(nextAdjacent)
        ? nextAdjacent
        : current.cache.adjacentChannelMinKm,
    },
    smtp: {
      host:
        input.smtp?.host !== undefined
          ? input.smtp.host.trim()
          : current.smtp.host,
      port:
        input.smtp?.port !== undefined && Number.isFinite(Number(input.smtp.port))
          ? Number(input.smtp.port)
          : current.smtp.port,
      secure:
        input.smtp?.secure !== undefined
          ? Boolean(input.smtp.secure)
          : current.smtp.secure,
      user:
        input.smtp?.user !== undefined
          ? input.smtp.user.trim()
          : current.smtp.user,
      encryptedPass: input.smtp?.clearPassword
        ? null
        : input.smtp?.password?.trim()
          ? encryptSecret(input.smtp.password.trim())
          : current.smtp.encryptedPass,
      fromName:
        input.smtp?.fromName !== undefined
          ? input.smtp.fromName.trim()
          : current.smtp.fromName,
      fromEmail:
        input.smtp?.fromEmail !== undefined
          ? input.smtp.fromEmail.trim()
          : current.smtp.fromEmail,
      nbtcNotifyEmail:
        input.smtp?.nbtcNotifyEmail !== undefined
          ? input.smtp.nbtcNotifyEmail.trim()
          : current.smtp.nbtcNotifyEmail,
      adminNotifyEmail:
        input.smtp?.adminNotifyEmail !== undefined
          ? input.smtp.adminNotifyEmail.trim()
          : current.smtp.adminNotifyEmail,
    },
    oauth: {
      publicBaseUrl:
        input.oauth?.publicBaseUrl !== undefined
          ? input.oauth.publicBaseUrl.trim()
          : current.oauth.publicBaseUrl,
      googleClientId:
        input.oauth?.googleClientId !== undefined
          ? input.oauth.googleClientId.trim()
          : current.oauth.googleClientId,
      encryptedGoogleClientSecret: input.oauth?.clearGoogleSecret
        ? null
        : input.oauth?.googleClientSecret?.trim()
          ? encryptSecret(input.oauth.googleClientSecret.trim())
          : current.oauth.encryptedGoogleClientSecret,
      lineChannelId:
        input.oauth?.lineChannelId !== undefined
          ? input.oauth.lineChannelId.trim()
          : current.oauth.lineChannelId,
      encryptedLineChannelSecret: input.oauth?.clearLineSecret
        ? null
        : input.oauth?.lineChannelSecret?.trim()
          ? encryptSecret(input.oauth.lineChannelSecret.trim())
          : current.oauth.encryptedLineChannelSecret,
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
