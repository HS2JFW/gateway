export type ColorThemeId =
  | "transformative-teal"
  | "classic-cobalt"
  | "neo-violet"
  | "bio-emerald"
  | "warm-terracotta"
  | "shack-amber";

export interface ColorThemePreset {
  id: ColorThemeId;
  name: string;
  shortName: string;
  tagline: string;
  swatch: string;
  accent: string;
}

export const DEFAULT_COLOR_THEME: ColorThemeId = "transformative-teal";

export const COLOR_THEMES: ColorThemePreset[] = [
  {
    id: "transformative-teal",
    name: "Transformative Teal",
    shortName: "Teal 2027",
    tagline: "เขียวน้ำทะเล-เทอร์ควอยซ์ เทรนด์หลัก 2027",
    swatch: "#0d9488",
    accent: "#06b6d4",
  },
  {
    id: "classic-cobalt",
    name: "Classic Cobalt",
    shortName: "Cobalt",
    tagline: "น้ำเงินสเลตมาตรฐาน คมชัด ทางการ",
    swatch: "#2563eb",
    accent: "#4f46e5",
  },
  {
    id: "neo-violet",
    name: "Neo-Violet",
    shortName: "Neo-Violet",
    tagline: "ม่วงอินดิโก้สไตล์ AI / Tech 2027",
    swatch: "#7c3aed",
    accent: "#a855f7",
  },
  {
    id: "bio-emerald",
    name: "Bio-Emerald",
    shortName: "Bio-Green",
    tagline: "เขียวมรกต-พฤกษา สบายตา ลดอาการล้า",
    swatch: "#059669",
    accent: "#10b981",
  },
  {
    id: "warm-terracotta",
    name: "Warm Terracotta",
    shortName: "Terracotta",
    tagline: "ส้มอิฐ-คอปเปอร์ อบอุ่นพรีเมียม 2027",
    swatch: "#ea580c",
    accent: "#f43f5e",
  },
  {
    id: "shack-amber",
    name: "Night Shack Amber",
    shortName: "Shack Amber",
    tagline: "อำพัน-ทองแดง ถนอมสายตาห้องวิทยุ",
    swatch: "#d97706",
    accent: "#f59e0b",
  },
];

export function isValidColorTheme(value: unknown): value is ColorThemeId {
  return (
    typeof value === "string" &&
    COLOR_THEMES.some((theme) => theme.id === value)
  );
}
