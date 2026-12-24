/**
 * Consistent colors for Linked Networks and Operational Statuses.
 */

export interface NetworkColorStyle {
  hex: string;
  badgeClass: string;
  dotClass: string;
}

const NETWORK_COLOR_MAP: Record<string, NetworkColorStyle> = {
  echolink: {
    hex: "#2563eb", // Blue
    badgeClass:
      "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800",
    dotClass: "bg-blue-600",
  },
  allstarlink: {
    hex: "#7c3aed", // Violet
    badgeClass:
      "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800",
    dotClass: "bg-violet-600",
  },
  dmr: {
    hex: "#059669", // Emerald
    badgeClass:
      "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
    dotClass: "bg-emerald-600",
  },
  ysf: {
    hex: "#d97706", // Amber
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
    dotClass: "bg-amber-600",
  },
  c4fm: {
    hex: "#d97706", // Amber
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
    dotClass: "bg-amber-600",
  },
  "d-star": {
    hex: "#0891b2", // Cyan
    badgeClass:
      "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800",
    dotClass: "bg-cyan-600",
  },
  dstar: {
    hex: "#0891b2",
    badgeClass:
      "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800",
    dotClass: "bg-cyan-600",
  },
  aprs: {
    hex: "#e11d48", // Rose
    badgeClass:
      "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
    dotClass: "bg-rose-600",
  },
  roip: {
    hex: "#ea580c", // Orange
    badgeClass:
      "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800",
    dotClass: "bg-orange-600",
  },
  zello: {
    hex: "#ca8a04", // Yellow
    badgeClass:
      "bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950/70 dark:text-yellow-300 dark:border-yellow-800",
    dotClass: "bg-yellow-600",
  },
};

const FALLBACK_COLORS: NetworkColorStyle[] = [
  {
    hex: "#4f46e5",
    badgeClass:
      "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800",
    dotClass: "bg-indigo-600",
  },
  {
    hex: "#0d9488",
    badgeClass:
      "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800",
    dotClass: "bg-teal-600",
  },
  {
    hex: "#db2777",
    badgeClass:
      "bg-pink-100 text-pink-800 border-pink-200 dark:bg-pink-950/70 dark:text-pink-300 dark:border-pink-800",
    dotClass: "bg-pink-600",
  },
  {
    hex: "#64748b",
    badgeClass:
      "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dotClass: "bg-slate-500",
  },
];

export function getNetworkColor(
  linkedNetwork: string,
  customColors?: Record<string, string>,
): NetworkColorStyle {
  const key = linkedNetwork.trim().toLowerCase();
  if (customColors) {
    for (const [customKey, hex] of Object.entries(customColors)) {
      if (
        customKey.trim().toLowerCase() === key &&
        /^#[0-9a-fA-F]{6}$/.test(hex.trim())
      ) {
        return {
          hex: hex.trim(),
          badgeClass:
            "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700",
          dotClass: "bg-slate-500",
        };
      }
    }
  }
  if (NETWORK_COLOR_MAP[key]) {
    return NETWORK_COLOR_MAP[key];
  }
  for (const [knownKey, style] of Object.entries(NETWORK_COLOR_MAP)) {
    if (key.includes(knownKey)) {
      return style;
    }
  }
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) % FALLBACK_COLORS.length;
  }
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

export function getStatusBadgeClass(status: string): string {
  const normalized = status.trim().toLowerCase();
  if (
    normalized.includes("operation") ||
    normalized.includes("active") ||
    normalized.includes("on-air") ||
    normalized.includes("ปกติ") ||
    normalized.includes("ได้รับใบอนุญาต")
  ) {
    return "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800";
  }
  if (
    normalized.includes("test") ||
    normalized.includes("maintenance") ||
    normalized.includes("ปรับปรุง") ||
    normalized.includes("อยู่ระหว่างขออนุญาต")
  ) {
    return "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800";
  }
  if (
    normalized.includes("off") ||
    normalized.includes("inactive") ||
    normalized.includes("cancel") ||
    normalized.includes("ปิด") ||
    normalized.includes("ยกเลิก")
  ) {
    return "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800";
  }
  return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}
