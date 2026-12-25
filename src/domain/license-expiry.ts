export type LicenseExpiryState =
  | "valid"
  | "expiring_90"
  | "expiring_30"
  | "expiring_7"
  | "expired"
  | "unknown";

export type LicenseReminderTier = "90d" | "30d" | "7d" | "expired";

export interface LicenseExpiryEvaluation {
  expireIso: string | null;
  daysRemaining: number | null;
  state: LicenseExpiryState;
  reminderTier: LicenseReminderTier | null;
  label: string;
}

const THAI_MONTH_MAP: Record<string, number> = {
  มกราคม: 1,
  "ม.ค.": 1,
  กุมภาพันธ์: 2,
  "ก.พ.": 2,
  มีนาคม: 3,
  "มี.ค.": 3,
  เมษายน: 4,
  "เม.ย.": 4,
  พฤษภาคม: 5,
  "พ.ค.": 5,
  มิถุนายน: 6,
  "มิ.ย.": 6,
  กรกฎาคม: 7,
  "ก.ค.": 7,
  สิงหาคม: 8,
  "ส.ค.": 8,
  กันยายน: 9,
  "ก.ย.": 9,
  ตุลาคม: 10,
  "ต.ค.": 10,
  พฤศจิกายน: 11,
  "พ.ย.": 11,
  ธันวาคม: 12,
  "ธ.ค.": 12,
};

/**
 * Parses ISO (YYYY-MM-DD), DD/MM/YYYY (CE or Thai BE), or Thai text date ("24 ธันวาคม 2569")
 * into a UTC date string `YYYY-MM-DD`.
 */
export function parseLicenseDateToIso(
  raw: string | null | undefined,
): string | null {
  const s = (raw ?? "").trim();
  if (!s || s === "-") return null;

  // 1. ISO YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    let year = Number(isoMatch[1]);
    if (year > 2400) year -= 543;
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // 2. Numeric D/M/YYYY or D-M-YYYY
  const slashMatch = s.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year > 2400) year -= 543;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // 3. Thai text date: "12 มิถุนายน 2563"
  const thaiMatch = s.match(/^(\d{1,2})\s+([^\s\d]+)\s+(\d{4})$/);
  if (thaiMatch) {
    const day = Number(thaiMatch[1]);
    const month = THAI_MONTH_MAP[thaiMatch[2]];
    let year = Number(thaiMatch[3]);
    if (year > 2400) year -= 543;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return null;
}

export function evaluateLicenseExpiry(
  expireDateRaw: string | null | undefined,
  nowMs: number = Date.now(),
): LicenseExpiryEvaluation {
  const expireIso = parseLicenseDateToIso(expireDateRaw);
  if (!expireIso) {
    return {
      expireIso: null,
      daysRemaining: null,
      state: "unknown",
      reminderTier: null,
      label: "",
    };
  }

  const [y, m, d] = expireIso.split("-").map(Number);
  const expireUtcMs = Date.UTC(y, m - 1, d);
  const nowDate = new Date(nowMs);
  const todayUtcMs = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate(),
  );
  const daysRemaining = Math.round(
    (expireUtcMs - todayUtcMs) / (24 * 60 * 60 * 1000),
  );

  if (daysRemaining < 0) {
    return {
      expireIso,
      daysRemaining,
      state: "expired",
      reminderTier: "expired",
      label: `ใบอนุญาตหมดอายุแล้ว (${Math.abs(daysRemaining)} วัน)`,
    };
  }
  if (daysRemaining === 0) {
    return {
      expireIso,
      daysRemaining: 0,
      state: "expiring_7",
      reminderTier: "7d",
      label: "ใบอนุญาตหมดอายุวันนี้",
    };
  }
  if (daysRemaining <= 7) {
    return {
      expireIso,
      daysRemaining,
      state: "expiring_7",
      reminderTier: "7d",
      label: `ใกล้หมดอายุ (เหลือ ${daysRemaining} วัน)`,
    };
  }
  if (daysRemaining <= 30) {
    return {
      expireIso,
      daysRemaining,
      state: "expiring_30",
      reminderTier: "30d",
      label: `ใกล้หมดอายุ (เหลือ ${daysRemaining} วัน)`,
    };
  }
  if (daysRemaining <= 90) {
    return {
      expireIso,
      daysRemaining,
      state: "expiring_90",
      reminderTier: "90d",
      label: `ใกล้หมดอายุ (เหลือ ${daysRemaining} วัน)`,
    };
  }

  return {
    expireIso,
    daysRemaining,
    state: "valid",
    reminderTier: null,
    label: `ยังมีอายุใช้งาน (เหลือ ${daysRemaining} วัน)`,
  };
}
