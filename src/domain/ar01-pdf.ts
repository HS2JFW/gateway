import fs from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  formatThaiBuddhistDate,
  type StationApplicationRecord,
} from "./ar01-types";

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN_X = 48;
const CONTENT_W = A4_WIDTH - MARGIN_X * 2;

const BLACK = rgb(0.08, 0.08, 0.08);
const GRAY = rgb(0.42, 0.42, 0.42);
const BORDER = rgb(0.25, 0.25, 0.25);
const LIGHT_BG = rgb(0.95, 0.96, 0.98);
const CHECK_COLOR = rgb(0.05, 0.28, 0.65);

let cachedFonts: { regular: Uint8Array; bold: Uint8Array } | null = null;

function loadSarabunFonts(): { regular: Uint8Array; bold: Uint8Array } {
  if (cachedFonts) return cachedFonts;
  const fontDir = path.join(process.cwd(), "public", "fonts");
  const regular = fs.readFileSync(path.join(fontDir, "Sarabun-Regular.ttf"));
  const bold = fs.readFileSync(path.join(fontDir, "Sarabun-Bold.ttf"));
  cachedFonts = { regular, bold };
  return cachedFonts;
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  const paragraphs = (text || "").replace(/\r\n/g, "\n").split("\n");

  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const ch of para) {
      const candidate = current + ch;
      if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
        lines.push(current);
        current = ch;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawFooter(page: PDFPage, regular: PDFFont, pageNumThai?: string) {
  if (pageNumThai) {
    const numW = regular.widthOfTextAtSize(pageNumThai, 11);
    page.drawText(pageNumThai, {
      x: (A4_WIDTH - numW) / 2,
      y: A4_HEIGHT - 36,
      size: 11,
      font: regular,
      color: BLACK,
    });
  }

  const label = "แบบคำขออนุญาตตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่น (แบบ AR-01)";
  const code = "คท.0-566/00";
  const labelW = regular.widthOfTextAtSize(label, 9);
  const codeW = regular.widthOfTextAtSize(code, 10);

  page.drawText(label, {
    x: A4_WIDTH - MARGIN_X - labelW,
    y: 42,
    size: 9,
    font: regular,
    color: GRAY,
  });
  page.drawText(code, {
    x: A4_WIDTH - MARGIN_X - codeW,
    y: 28,
    size: 10,
    font: regular,
    color: BLACK,
  });
}

function drawBox(
  page: PDFPage,
  x: number,
  topY: number,
  w: number,
  h: number,
  fill?: ReturnType<typeof rgb>,
) {
  page.drawRectangle({
    x,
    y: topY - h,
    width: w,
    height: h,
    borderColor: BORDER,
    borderWidth: 0.75,
    ...(fill ? { color: fill } : {}),
  });
}

function drawCheckbox(
  page: PDFPage,
  x: number,
  yBottom: number,
  checked: boolean,
  size = 10,
) {
  page.drawRectangle({
    x,
    y: yBottom,
    width: size,
    height: size,
    borderColor: BORDER,
    borderWidth: 0.85,
  });
  if (checked) {
    // Crisp vector checkmark
    page.drawLine({
      start: { x: x + 2, y: yBottom + size * 0.45 },
      end: { x: x + size * 0.42, y: yBottom + 2 },
      thickness: 1.5,
      color: CHECK_COLOR,
    });
    page.drawLine({
      start: { x: x + size * 0.42, y: yBottom + 2 },
      end: { x: x + size - 1.8, y: yBottom + size - 2 },
      thickness: 1.5,
      color: CHECK_COLOR,
    });
  }
}

function drawLabeledRow(
  page: PDFPage,
  topY: number,
  h: number,
  labelW: number,
  label: string,
  value: string,
  regular: PDFFont,
  bold: PDFFont,
) {
  drawBox(page, MARGIN_X, topY, labelW, h);
  drawBox(page, MARGIN_X + labelW, topY, CONTENT_W - labelW, h);
  page.drawText(label, {
    x: MARGIN_X + 6,
    y: topY - 15,
    size: 10.5,
    font: regular,
    color: BLACK,
  });
  if (value) {
    page.drawText(value.slice(0, 75), {
      x: MARGIN_X + labelW + 8,
      y: topY - 15,
      size: 10.5,
      font: bold,
      color: BLACK,
    });
  }
  return topY - h;
}

function drawSplitRow(
  page: PDFPage,
  topY: number,
  h: number,
  leftLabelW: number,
  leftLabel: string,
  leftVal: string,
  rightLabelW: number,
  rightLabel: string,
  rightVal: string,
  regular: PDFFont,
  bold: PDFFont,
) {
  const half = CONTENT_W / 2;
  drawBox(page, MARGIN_X, topY, leftLabelW, h);
  drawBox(page, MARGIN_X + leftLabelW, topY, half - leftLabelW, h);
  drawBox(page, MARGIN_X + half, topY, rightLabelW, h);
  drawBox(page, MARGIN_X + half + rightLabelW, topY, half - rightLabelW, h);

  page.drawText(leftLabel, {
    x: MARGIN_X + 6,
    y: topY - 15,
    size: 10.5,
    font: regular,
    color: BLACK,
  });
  if (leftVal) {
    page.drawText(leftVal.slice(0, 35), {
      x: MARGIN_X + leftLabelW + 6,
      y: topY - 15,
      size: 10.5,
      font: bold,
      color: BLACK,
    });
  }
  page.drawText(rightLabel, {
    x: MARGIN_X + half + 6,
    y: topY - 15,
    size: 10.5,
    font: regular,
    color: BLACK,
  });
  if (rightVal) {
    page.drawText(rightVal.slice(0, 35), {
      x: MARGIN_X + half + rightLabelW + 6,
      y: topY - 15,
      size: 10.5,
      font: bold,
      color: BLACK,
    });
  }
  return topY - h;
}

function drawSectionHeader(
  page: PDFPage,
  topY: number,
  title: string,
  bold: PDFFont,
): number {
  const h = 23;
  drawBox(page, MARGIN_X, topY, CONTENT_W, h, LIGHT_BG);
  page.drawText(title, {
    x: MARGIN_X + 8,
    y: topY - 16,
    size: 11,
    font: bold,
    color: BLACK,
  });
  return topY - h;
}

/**
 * Generates the official 6-page NBTC AR-01 (คท.0-566/00) PDF with embedded Sarabun Thai fonts.
 */
export async function generateAr01Pdf(
  record: StationApplicationRecord,
): Promise<Uint8Array> {
  const { payload: p, association: a } = record;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const fontBytes = loadSarabunFonts();
  const regular = await pdfDoc.embedFont(fontBytes.regular);
  const bold = await pdfDoc.embedFont(fontBytes.bold);

  // =========================================================================
  // PAGE 1 — Header + ส่วนที่ ๑ การเก็บรักษาข้อมูล
  // =========================================================================
  const p1 = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  drawFooter(p1, regular);

  let y = A4_HEIGHT - 46;
  // Header 3-column official box
  const hdrH = 68;
  const col1W = 90;
  const col3W = 140;
  const col2W = CONTENT_W - col1W - col3W;
  drawBox(p1, MARGIN_X, y, col1W, hdrH);
  drawBox(p1, MARGIN_X + col1W, y, col2W, hdrH);
  drawBox(p1, MARGIN_X + col1W + col2W, y, col3W, 24);
  drawBox(p1, MARGIN_X + col1W + col2W, y - 24, col3W, hdrH - 24);

  p1.drawText("กสทช.", {
    x: MARGIN_X + 24,
    y: y - 42,
    size: 18,
    font: bold,
    color: rgb(0.75, 0.12, 0.12),
  });
  p1.drawText("แบบคำขออนุญาต", {
    x: MARGIN_X + col1W + 84,
    y: y - 26,
    size: 14,
    font: bold,
    color: BLACK,
  });
  p1.drawText("ตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่น", {
    x: MARGIN_X + col1W + 18,
    y: y - 46,
    size: 12,
    font: bold,
    color: BLACK,
  });
  p1.drawText("แบบ AR-01", {
    x: MARGIN_X + col1W + col2W + 42,
    y: y - 16,
    size: 11.5,
    font: bold,
    color: BLACK,
  });
  p1.drawText("สำหรับเจ้าหน้าที่", {
    x: MARGIN_X + col1W + col2W + 38,
    y: y - 36,
    size: 9,
    font: bold,
    color: BLACK,
  });
  p1.drawText(`เอกสารเลขที่ ${a.documentNumber || record.referenceCode}`, {
    x: MARGIN_X + col1W + col2W + 6,
    y: y - 50,
    size: 8.5,
    font: regular,
    color: BLACK,
  });
  p1.drawText(`วันที่ ${a.documentDate || formatThaiBuddhistDate(p.submittedDateIso)}`, {
    x: MARGIN_X + col1W + col2W + 6,
    y: y - 62,
    size: 8.5,
    font: regular,
    color: BLACK,
  });

  y -= hdrH + 18;
  y = drawSectionHeader(p1, y, "ส่วนที่ ๑ การเก็บรักษาข้อมูล", bold);

  const infoBox1H = 228;
  drawBox(p1, MARGIN_X, y, CONTENT_W, infoBox1H);
  const bullets1 = [
    "ข้อมูลที่เก็บรวบรวมในแบบฟอร์มนี้ ประกอบด้วย",
    "  •  ชื่อ และสัญญาณเรียกขาน",
    "  •  สำเนาใบอนุญาตพนักงานวิทยุสมัครเล่น",
    "  •  ที่อยู่ทางไปรษณีย์ หมายเลขโทรศัพท์ E-mail และ Web site",
    "  •  ข้อมูลที่เกี่ยวข้องกับคุณสมบัติของสถานีต่างๆ ได้แก่",
    "        -  จังหวัดที่ตั้ง",
    "        -  ประเภทของสถานี",
    "        -  เหตุผลที่ขอรับอนุญาต",
    "        -  ย่านความถี่ที่ขอรับอนุญาต",
    "        -  ตำแหน่งที่ตั้งของสถานี",
    "        -  ข้อมูลระบบเครื่องรับ-ส่ง และสายอากาศ",
    "        -  ผู้ประสานงานกรณีต้องการปิดการใช้งาน (Closedown)",
    "        -  แผนภูมิคาดการณ์การแพร่กระจายคลื่นของสถานี พร้อมรายละเอียด",
  ];
  let ty = y - 18;
  for (const line of bullets1) {
    p1.drawText(line, { x: MARGIN_X + 10, y: ty, size: 10.5, font: regular, color: BLACK });
    ty -= 16.5;
  }
  y -= infoBox1H;

  const infoBox2H = 148;
  drawBox(p1, MARGIN_X, y, CONTENT_W, infoBox2H);
  const bullets2 = [
    "ข้อมูลดังกล่าวจะถูกส่งมายังสำนักงาน กสทช. เพื่อประกอบการพิจารณาอนุญาต ดังนั้น สมาคมวิทยุสมัครเล่นที่",
    "ทำหน้าที่บริหารสถานีวิทยุสมัครเล่นควบคุมข่ายจะเก็บข้อมูลดังต่อไปนี้ไว้เพื่อการบริหารจัดการภายใน และเป็นการ",
    "ให้ข้อมูลที่จำเป็นกับผู้ใช้งาน ซึ่งข้อมูลเหล่านี้จะถูกเปิดเผยผ่าน Website ที่จัดทำขึ้น",
    "  •  สัญญาณเรียกขานของสถานี",
    "  •  ความถี่ที่ใช้งาน",
    "  •  วิธีการใช้งานสถานี",
    "  •  ชื่อและสัญญาณเรียกขานของผู้รับใบอนุญาต",
  ];
  ty = y - 18;
  for (const line of bullets2) {
    p1.drawText(line, { x: MARGIN_X + 10, y: ty, size: 10.5, font: regular, color: BLACK });
    ty -= 18;
  }
  y -= infoBox2H;

  const consentBoxH = 82;
  drawBox(p1, MARGIN_X, y, CONTENT_W, consentBoxH);
  p1.drawText(
    "กรุณาทำเครื่องหมาย ✓ สำหรับแจ้งความประสงค์เกี่ยวกับการให้แสดงตำแหน่งที่แท้จริงของที่ตั้งของสถานี",
    { x: MARGIN_X + 10, y: y - 18, size: 10.5, font: bold, color: BLACK },
  );
  p1.drawText(
    "(สำนักงาน กสทช. หรือสมาคมวิทยุสมัครเล่นที่ทำหน้าที่บริหารสถานีวิทยุสมัครเล่นควบคุมข่าย จะแสดงตำแหน่งที่ตั้งของสถานี",
    { x: MARGIN_X + 10, y: y - 34, size: 9.5, font: regular, color: BLACK },
  );
  p1.drawText("ที่แท้จริงของสถานี ยกเว้นท่านจะกำหนดเป็นอย่างอื่น)", {
    x: MARGIN_X + 10,
    y: y - 48,
    size: 9.5,
    font: regular,
    color: BLACK,
  });

  drawCheckbox(p1, MARGIN_X + 90, y - 72, p.locationConsent === "agree", 11);
  p1.drawText("เห็นด้วย", { x: MARGIN_X + 108, y: y - 70, size: 11, font: bold, color: BLACK });

  drawCheckbox(p1, MARGIN_X + 290, y - 72, p.locationConsent === "disagree", 11);
  p1.drawText("ไม่เห็นด้วย/ปกปิด", {
    x: MARGIN_X + 308,
    y: y - 70,
    size: 11,
    font: bold,
    color: BLACK,
  });
  y -= consentBoxH;

  const noteBoxH = 44;
  drawBox(p1, MARGIN_X, y, CONTENT_W, noteBoxH);
  p1.drawText("หมายเหตุ", { x: MARGIN_X + 10, y: y - 16, size: 10, font: bold, color: BLACK });
  p1.drawText("หากเห็นด้วยกับการแสดงผลตำแหน่งที่แท้จริง สามารถร้องขอให้ยกเลิกได้ภายหลัง", {
    x: MARGIN_X + 10,
    y: y - 32,
    size: 10,
    font: regular,
    color: BLACK,
  });

  // =========================================================================
  // PAGE 2 — ส่วนที่ ๒ ข้อมูลผู้ขอรับอนุญาต + ส่วนที่ ๓ ข้อมูลการให้บริการ
  // =========================================================================
  const p2 = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  drawFooter(p2, regular, "-๒-");

  y = A4_HEIGHT - 56;
  y = drawSectionHeader(p2, y, "ส่วนที่ ๒ ข้อมูลผู้ขอรับอนุญาต", bold);
  y = drawLabeledRow(p2, y, 22, 110, "ชื่อ - นามสกุล", p.applicantName, regular, bold);
  y = drawLabeledRow(p2, y, 22, 150, "สัญญาณเรียกขาน (Call sign)", p.applicantCallsign, regular, bold);
  y = drawLabeledRow(p2, y, 22, 80, "ที่อยู่", p.applicantAddress.addressLine, regular, bold);
  y = drawSplitRow(
    p2,
    y,
    22,
    60,
    "ตำบล",
    p.applicantAddress.subdistrict,
    60,
    "อำเภอ",
    p.applicantAddress.district,
    regular,
    bold,
  );
  y = drawSplitRow(
    p2,
    y,
    22,
    60,
    "จังหวัด",
    p.applicantAddress.province,
    75,
    "รหัสไปรษณีย์",
    p.applicantAddress.postalCode,
    regular,
    bold,
  );
  drawBox(p2, MARGIN_X, y, CONTENT_W, 20, LIGHT_BG);
  p2.drawText("หมายเลขโทรศัพท์ที่ติดต่อได้", {
    x: MARGIN_X + 6,
    y: y - 14,
    size: 10,
    font: regular,
    color: BLACK,
  });
  y -= 20;
  y = drawSplitRow(
    p2,
    y,
    22,
    75,
    "โทรศัพท์บ้าน",
    p.homePhone,
    90,
    "โทรศัพท์เคลื่อนที่",
    p.mobilePhone,
    regular,
    bold,
  );
  y = drawLabeledRow(p2, y, 22, 75, "E-mail", p.email, regular, bold);

  y -= 18;
  y = drawSectionHeader(p2, y, "ส่วนที่ ๓ ข้อมูลการให้บริการ", bold);
  y = drawLabeledRow(p2, y, 24, 125, "จังหวัดที่ตั้งของสถานี", p.stationProvince, regular, bold);

  // ประเภทของสถานี
  const typeH = 152;
  drawBox(p2, MARGIN_X, y, CONTENT_W, typeH);
  p2.drawText("ประเภทของสถานี (กรุณาทำเครื่องหมาย ✓ ในช่อง □)", {
    x: MARGIN_X + 8,
    y: y - 16,
    size: 10.5,
    font: bold,
    color: BLACK,
  });
  p2.drawText("•  สถานีชนิดเสียงพูดแบบ Simplex Analog Voice Gateway", {
    x: MARGIN_X + 20,
    y: y - 34,
    size: 10,
    font: regular,
    color: BLACK,
  });
  drawCheckbox(p2, MARGIN_X + 46, y - 54, p.stationType === "echolink");
  p2.drawText("EchoLink", { x: MARGIN_X + 62, y: y - 52, size: 10, font: regular, color: BLACK });
  drawCheckbox(p2, MARGIN_X + 46, y - 70, p.stationType === "allstarlink");
  p2.drawText("AllStarLink", { x: MARGIN_X + 62, y: y - 68, size: 10, font: regular, color: BLACK });

  p2.drawText("•  สถานีชนิดเสียงพูดแบบ Simplex Digital Voice Gateway", {
    x: MARGIN_X + 20,
    y: y - 88,
    size: 10,
    font: regular,
    color: BLACK,
  });
  drawCheckbox(p2, MARGIN_X + 46, y - 106, p.stationType === "dstar");
  p2.drawText("D-STAR (Digital Smart Technologies for Amateur Radio)", {
    x: MARGIN_X + 62,
    y: y - 104,
    size: 10,
    font: regular,
    color: BLACK,
  });
  drawCheckbox(p2, MARGIN_X + 46, y - 122, p.stationType === "dmr");
  p2.drawText("DMR (Digital Mobile Radio)", {
    x: MARGIN_X + 62,
    y: y - 120,
    size: 10,
    font: regular,
    color: BLACK,
  });
  drawCheckbox(p2, MARGIN_X + 46, y - 138, p.stationType === "wires");
  p2.drawText("WIRES (Wide-coverage Internet Repeater Enhancement System)", {
    x: MARGIN_X + 62,
    y: y - 136,
    size: 10,
    font: regular,
    color: BLACK,
  });
  y -= typeH;

  const repLinkH = 24;
  drawBox(p2, MARGIN_X, y, CONTENT_W, repLinkH);
  drawCheckbox(p2, MARGIN_X + 24, y - 17, p.stationType === "rf_repeater_link");
  p2.drawText("สถานีทวนสัญญาณเชื่อมโยงผ่านอินเทอร์เน็ต (RF Repeater Link)", {
    x: MARGIN_X + 40,
    y: y - 15,
    size: 10,
    font: regular,
    color: BLACK,
  });
  y -= repLinkH;

  // เหตุผลที่ขอรับอนุญาต
  const reasonH = 104;
  drawBox(p2, MARGIN_X, y, CONTENT_W, reasonH);
  p2.drawText("เหตุผลที่ขอรับอนุญาต (กรุณาทำเครื่องหมาย ✓ ในช่อง □)", {
    x: MARGIN_X + 8,
    y: y - 16,
    size: 10.5,
    font: bold,
    color: BLACK,
  });
  const reasonRows: [string, string][] = [
    ["new", "ขออนุญาตใหม่"],
    ["renewal", "ขออนุญาต กรณีใบอนุญาตเดิมหมดอายุ"],
    ["relocate", "ขอย้ายสถานที่ติดตั้ง"],
    ["change_frequency", "ขอเปลี่ยนแปลงความถี่ใช้งาน"],
    ["cancel", "แจ้งยกเลิกการใช้งาน"],
  ];
  reasonRows.forEach(([key, label], idx) => {
    const ry = y - 34 - idx * 16;
    drawCheckbox(p2, MARGIN_X + 24, ry - 2, p.reason === key);
    p2.drawText(label, { x: MARGIN_X + 40, y: ry, size: 10, font: regular, color: BLACK });
  });
  y -= reasonH;

  // ย่านความถี่ที่ขอรับอนุญาต
  const bandH = 58;
  drawBox(p2, MARGIN_X, y, CONTENT_W, bandH);
  p2.drawText("ย่านความถี่ที่ขอรับอนุญาต (กรุณาทำเครื่องหมาย ✓ ในช่อง □)", {
    x: MARGIN_X + 8,
    y: y - 16,
    size: 10.5,
    font: bold,
    color: BLACK,
  });
  drawCheckbox(p2, MARGIN_X + 24, y - 36, p.frequencyBands.includes("10m_28mhz"));
  p2.drawText("๑๐ เมตร (28 MHz)", { x: MARGIN_X + 40, y: y - 34, size: 10, font: regular, color: BLACK });
  drawCheckbox(p2, MARGIN_X + 24, y - 52, p.frequencyBands.includes("2m_144mhz"));
  p2.drawText("๒ เมตร (144 MHz)", { x: MARGIN_X + 40, y: y - 50, size: 10, font: regular, color: BLACK });
  y -= bandH;

  drawBox(p2, MARGIN_X, y, CONTENT_W, 20, LIGHT_BG);
  p2.drawText("ความถี่ที่คาดว่าจะใช้งาน", {
    x: MARGIN_X + 8,
    y: y - 14,
    size: 10,
    font: bold,
    color: BLACK,
  });
  y -= 20;
  y = drawLabeledRow(p2, y, 26, 95, "ความถี่ที่ ๑", p.expectedFrequency1, regular, bold);
  drawLabeledRow(p2, y, 26, 95, "ความถี่ที่ ๒", p.expectedFrequency2, regular, bold);

  // =========================================================================
  // PAGE 3 — ส่วนที่ ๔ ตำแหน่งที่ตั้งสถานี + ส่วนที่ ๕ ข้อมูลอุปกรณ์ (ตอนที่ 1)
  // =========================================================================
  const p3 = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  drawFooter(p3, regular, "-๓-");

  y = A4_HEIGHT - 56;
  y = drawSectionHeader(p3, y, "ส่วนที่ ๔ ตำแหน่งที่ตั้งสถานี", bold);
  drawBox(p3, MARGIN_X, y, CONTENT_W, 20, LIGHT_BG);
  p3.drawText("ตำแหน่งตาม WGS84 ให้กรอกข้อมูลเป็นแบบทศนิยม (Decimal) เช่น 13.123456, 100.123456", {
    x: MARGIN_X + 8,
    y: y - 14,
    size: 9.5,
    font: regular,
    color: BLACK,
  });
  y -= 20;
  y = drawLabeledRow(p3, y, 22, 110, "Latitude", p.latitude, regular, bold);
  y = drawLabeledRow(p3, y, 22, 110, "Longitude", p.longitude, regular, bold);
  y = drawLabeledRow(
    p3,
    y,
    26,
    220,
    "IARU Grid locator (ความละเอียด ๖ หลัก)",
    p.gridLocator,
    regular,
    bold,
  );

  const stAddrChoiceH = 54;
  drawBox(p3, MARGIN_X, y, CONTENT_W, stAddrChoiceH);
  p3.drawText("สถานที่ตั้งสถานี (กรุณาทำเครื่องหมาย ✓ ในช่อง □)", {
    x: MARGIN_X + 8,
    y: y - 15,
    size: 10,
    font: bold,
    color: BLACK,
  });
  drawCheckbox(p3, MARGIN_X + 16, y - 34, p.sameAddressAsApplicant);
  p3.drawText("ที่เดียวกับที่อยู่ของผู้ขอรับอนุญาต", {
    x: MARGIN_X + 32,
    y: y - 32,
    size: 10,
    font: regular,
    color: BLACK,
  });
  drawCheckbox(p3, MARGIN_X + 16, y - 49, !p.sameAddressAsApplicant);
  p3.drawText("ที่อื่น กรุณากรอกรายละเอียด", {
    x: MARGIN_X + 32,
    y: y - 47,
    size: 10,
    font: regular,
    color: BLACK,
  });
  y -= stAddrChoiceH;

  const stAddr = p.sameAddressAsApplicant
    ? { addressLine: "", subdistrict: "", district: "", province: "", postalCode: "" }
    : p.stationAddress;
  y = drawLabeledRow(p3, y, 22, 75, "ที่อยู่", stAddr.addressLine, regular, bold);
  y = drawSplitRow(p3, y, 22, 60, "ตำบล", stAddr.subdistrict, 60, "อำเภอ", stAddr.district, regular, bold);
  y = drawSplitRow(p3, y, 22, 60, "จังหวัด", stAddr.province, 75, "รหัสไปรษณีย์", stAddr.postalCode, regular, bold);

  y -= 16;
  y = drawSectionHeader(p3, y, "ส่วนที่ ๕ ข้อมูลอุปกรณ์", bold);
  drawBox(p3, MARGIN_X, y, CONTENT_W, 24);
  drawCheckbox(p3, MARGIN_X + 10, y - 17, p.sameTxRxTransceiver);
  p3.drawText("เครื่องวิทยุคมนาคม ภาคส่งและภาครับ เครื่องเดียวกัน (ให้กรอกเฉพาะเครื่องวิทยุคมนาคม - ภาคส่ง)", {
    x: MARGIN_X + 26,
    y: y - 15,
    size: 9.5,
    font: regular,
    color: BLACK,
  });
  y -= 24;

  drawBox(p3, MARGIN_X, y, CONTENT_W, 20, LIGHT_BG);
  p3.drawText("เครื่องวิทยุคมนาคม - ภาคส่ง", { x: MARGIN_X + 8, y: y - 14, size: 10, font: bold, color: BLACK });
  y -= 20;
  y = drawSplitRow(p3, y, 22, 70, "ตราอักษร", p.txBrand, 50, "รุ่น", p.txModel, regular, bold);
  y = drawLabeledRow(p3, y, 22, 160, "กำลังส่งของเครื่องส่ง (วัตต์)", p.txPowerWatts, regular, bold);

  drawBox(p3, MARGIN_X, y, CONTENT_W, 20, LIGHT_BG);
  p3.drawText("เครื่องวิทยุคมนาคม - ภาครับ", { x: MARGIN_X + 8, y: y - 14, size: 10, font: bold, color: BLACK });
  y -= 20;
  y = drawSplitRow(
    p3,
    y,
    22,
    70,
    "ตราอักษร",
    p.sameTxRxTransceiver ? "" : p.rxBrand,
    50,
    "รุ่น",
    p.sameTxRxTransceiver ? "" : p.rxModel,
    regular,
    bold,
  );

  // FM Narrow, CTCSS, DTMF
  const drawSupportRow = (
    topY: number,
    label: string,
    yes: boolean,
  ): number => {
    const h = 24;
    drawBox(p3, MARGIN_X, topY, 210, h);
    drawBox(p3, MARGIN_X + 210, topY, CONTENT_W - 210, h);
    p3.drawText(label, { x: MARGIN_X + 6, y: topY - 15, size: 10, font: regular, color: BLACK });
    drawCheckbox(p3, MARGIN_X + 224, topY - 17, yes);
    p3.drawText("รองรับ", { x: MARGIN_X + 240, y: topY - 15, size: 10, font: regular, color: BLACK });
    drawCheckbox(p3, MARGIN_X + 350, topY - 17, !yes);
    p3.drawText("ไม่รองรับ", { x: MARGIN_X + 366, y: topY - 15, size: 10, font: regular, color: BLACK });
    return topY - h;
  };

  y = drawSupportRow(y, "เป็นเครื่องที่รองรับการใช้งาน FM Narrow หรือไม่", p.supportsFmNarrow === "yes");
  y = drawSupportRow(y, "เป็นเครื่องที่รองรับการใช้งาน CTCSS หรือไม่", p.supportsCtcss === "yes");

  const dtmfH = 38;
  drawBox(p3, MARGIN_X, y, 210, dtmfH);
  drawBox(p3, MARGIN_X + 210, y, CONTENT_W - 210, dtmfH);
  p3.drawText("เป็นเครื่องที่รองรับการใช้งาน DTMF หรือไม่", {
    x: MARGIN_X + 6,
    y: y - 22,
    size: 10,
    font: regular,
    color: BLACK,
  });
  drawCheckbox(p3, MARGIN_X + 224, y - 16, p.dtmfSupport === "hardware");
  p3.drawText("รองรับด้วย Hardware", { x: MARGIN_X + 240, y: y - 14, size: 9.5, font: regular, color: BLACK });
  drawCheckbox(p3, MARGIN_X + 224, y - 32, p.dtmfSupport === "software");
  p3.drawText("รองรับด้วย software", { x: MARGIN_X + 240, y: y - 30, size: 9.5, font: regular, color: BLACK });
  drawCheckbox(p3, MARGIN_X + 350, y - 24, p.dtmfSupport === "no");
  p3.drawText("ไม่รองรับ", { x: MARGIN_X + 366, y: y - 22, size: 9.5, font: regular, color: BLACK });
  y -= dtmfH;

  drawBox(p3, MARGIN_X, y, CONTENT_W, 20, LIGHT_BG);
  p3.drawText("ข้อมูลสำหรับคำนวณกำลังส่ง", { x: MARGIN_X + 8, y: y - 14, size: 10, font: bold, color: BLACK });
  y -= 20;

  drawBox(p3, MARGIN_X, y, CONTENT_W, 24);
  drawCheckbox(p3, MARGIN_X + 10, y - 17, p.sameTxRxAntenna);
  p3.drawText("ชนิดของสายอากาศ (ภาคส่งและภาครับ ต้นเดียวกันให้กรอกเฉพาะ ชนิดของสายอากาศ - ภาคส่ง)", {
    x: MARGIN_X + 26,
    y: y - 15,
    size: 9.5,
    font: regular,
    color: BLACK,
  });
  y -= 24;

  const antTxTopH = 112;
  drawBox(p3, MARGIN_X, y, CONTENT_W, antTxTopH);
  p3.drawText("ชนิดของสายอากาศ – ภาคส่ง (กรุณาทำเครื่องหมาย ✓ ในช่อง □)", {
    x: MARGIN_X + 8,
    y: y - 16,
    size: 10,
    font: bold,
    color: BLACK,
  });
  drawCheckbox(p3, MARGIN_X + 24, y - 34, p.txAntenna.pattern === "omni");
  p3.drawText("รอบตัว", { x: MARGIN_X + 40, y: y - 32, size: 10, font: regular, color: BLACK });
  drawCheckbox(p3, MARGIN_X + 130, y - 34, p.txAntenna.pattern === "semi_omni");
  p3.drawText("กึ่งรอบตัว", { x: MARGIN_X + 146, y: y - 32, size: 10, font: regular, color: BLACK });
  drawCheckbox(p3, MARGIN_X + 250, y - 34, p.txAntenna.pattern === "directional");
  p3.drawText("ทิศทาง", { x: MARGIN_X + 266, y: y - 32, size: 10, font: regular, color: BLACK });

  p3.drawText("อธิบายลักษณะสายอากาศเพิ่มเติม เช่น รุ่น บริษัทผู้ผลิต ลักษณะการติดตั้ง", {
    x: MARGIN_X + 14,
    y: y - 54,
    size: 9.5,
    font: regular,
    color: GRAY,
  });
  const txDescLines = wrapText(p.txAntenna.description, regular, 10, CONTENT_W - 28).slice(0, 3);
  txDescLines.forEach((ln, idx) => {
    p3.drawText(ln, { x: MARGIN_X + 14, y: y - 72 - idx * 15, size: 10, font: bold, color: BLACK });
  });

  // =========================================================================
  // PAGE 4 — ส่วนที่ ๕ (ต่อ) + ส่วนที่ ๖ ผู้ประสานงาน Closedown
  // =========================================================================
  const p4 = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  drawFooter(p4, regular, "-๔-");

  y = A4_HEIGHT - 56;
  y = drawLabeledRow(p4, y, 24, 185, "ทิศทางของสายอากาศ (องศา) เหนือ=0", p.txAntenna.azimuthDeg, regular, bold);
  y = drawLabeledRow(p4, y, 22, 185, "อัตราขยายของสายอากาศ (dBd)", p.txAntenna.gainDbd, regular, bold);
  y = drawLabeledRow(p4, y, 22, 185, "ความสูงจากระดับพื้นดิน (เมตร)", p.txAntenna.heightMeters, regular, bold);
  y = drawSplitRow(p4, y, 22, 120, "ชนิดของสายนำสัญญาณ", p.txAntenna.feedlineType, 70, "ความยาว", p.txAntenna.feedlineLength, regular, bold);

  const rxAnt = p.sameTxRxAntenna
    ? { pattern: "", description: "", azimuthDeg: "", gainDbd: "", heightMeters: "", feedlineType: "", feedlineLength: "" }
    : p.rxAntenna;

  const antRxTopH = 104;
  drawBox(p4, MARGIN_X, y, CONTENT_W, antRxTopH);
  p4.drawText("ชนิดของสายอากาศ – ภาครับ (กรุณาทำเครื่องหมาย ✓ ในช่อง □)", {
    x: MARGIN_X + 8,
    y: y - 16,
    size: 10,
    font: bold,
    color: BLACK,
  });
  drawCheckbox(p4, MARGIN_X + 24, y - 34, rxAnt.pattern === "omni");
  p4.drawText("รอบตัว", { x: MARGIN_X + 40, y: y - 32, size: 10, font: regular, color: BLACK });
  drawCheckbox(p4, MARGIN_X + 130, y - 34, rxAnt.pattern === "semi_omni");
  p4.drawText("กึ่งรอบตัว", { x: MARGIN_X + 146, y: y - 32, size: 10, font: regular, color: BLACK });
  drawCheckbox(p4, MARGIN_X + 250, y - 34, rxAnt.pattern === "directional");
  p4.drawText("ทิศทาง", { x: MARGIN_X + 266, y: y - 32, size: 10, font: regular, color: BLACK });
  p4.drawText("อธิบายลักษณะสายอากาศเพิ่มเติม เช่น รุ่น บริษัทผู้ผลิต ลักษณะการติดตั้ง", {
    x: MARGIN_X + 14,
    y: y - 54,
    size: 9.5,
    font: regular,
    color: GRAY,
  });
  const rxDescLines = wrapText(rxAnt.description, regular, 10, CONTENT_W - 28).slice(0, 2);
  rxDescLines.forEach((ln, idx) => {
    p4.drawText(ln, { x: MARGIN_X + 14, y: y - 72 - idx * 15, size: 10, font: bold, color: BLACK });
  });
  y -= antRxTopH;

  y = drawLabeledRow(p4, y, 24, 185, "ทิศทางของสายอากาศ (องศา) เหนือ=0", rxAnt.azimuthDeg, regular, bold);
  y = drawLabeledRow(p4, y, 22, 185, "อัตราขยายของสายอากาศ (dBd)", rxAnt.gainDbd, regular, bold);
  y = drawLabeledRow(p4, y, 22, 185, "ความสูงจากระดับพื้นดิน (เมตร)", rxAnt.heightMeters, regular, bold);
  y = drawSplitRow(p4, y, 22, 120, "ชนิดของสายนำสัญญาณ", rxAnt.feedlineType, 70, "ความยาว", rxAnt.feedlineLength, regular, bold);

  // ส่วนที่ 6 Closedown Coordinators
  y -= 20;
  y = drawSectionHeader(p4, y, "ส่วนที่ ๖ ข้อมูล ผู้ประสานงานกรณีต้องการปิดการใช้งาน (Closedown)", bold);

  const drawCoordinatorBlock = (
    topY: number,
    title: string,
    coord: StationApplicationRecord["payload"]["coordinator1"],
  ): number => {
    let cy = topY;
    drawBox(p4, MARGIN_X, cy, CONTENT_W, 20, LIGHT_BG);
    p4.drawText(title, { x: MARGIN_X + 8, y: cy - 14, size: 10, font: bold, color: BLACK });
    cy -= 20;

    // Response time row with 6 minute cells (5, 10, 15, 20, 25, 30)
    const labelW = 240;
    const cellW = (CONTENT_W - labelW) / 6;
    drawBox(p4, MARGIN_X, cy, labelW, 24);
    p4.drawText("เวลาที่สามารถใช้ในการปิดสถานี (นาที)", {
      x: MARGIN_X + 8,
      y: cy - 15,
      size: 10,
      font: regular,
      color: BLACK,
    });
    const mins: [number, string][] = [
      [5, "๕"],
      [10, "๑๐"],
      [15, "๑๕"],
      [20, "๒๐"],
      [25, "๒๕"],
      [30, "๓๐"],
    ];
    mins.forEach(([mVal, mThai], idx) => {
      const cx = MARGIN_X + labelW + idx * cellW;
      const selected = coord.responseMinutes === mVal;
      drawBox(p4, cx, cy, cellW, 24, selected ? rgb(0.86, 0.92, 1) : undefined);
      p4.drawText(selected ? `✓ ${mThai}` : mThai, {
        x: cx + (selected ? 8 : 14),
        y: cy - 15,
        size: 10,
        font: selected ? bold : regular,
        color: selected ? CHECK_COLOR : BLACK,
      });
    });
    cy -= 24;

    cy = drawLabeledRow(p4, cy, 22, 130, "ชื่อ - นามสกุล", coord.fullName, regular, bold);
    cy = drawLabeledRow(p4, cy, 22, 130, "สัญญาณเรียกขาน", coord.callsign, regular, bold);
    cy = drawLabeledRow(p4, cy, 22, 130, "หมายเลขโทรศัพท์เคลื่อนที่", coord.mobilePhone, regular, bold);
    return cy;
  };

  y = drawCoordinatorBlock(y, "ผู้ประสานงานที่ ๑", p.coordinator1);
  y -= 16;
  drawCoordinatorBlock(y, "ผู้ประสานงานที่ ๒", p.coordinator2);

  // =========================================================================
  // PAGE 5 — ส่วนที่ ๗ DTMF + ส่วนที่ ๘ รับรองเอกสาร
  // =========================================================================
  const p5 = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  drawFooter(p5, regular, "-๕-");

  y = A4_HEIGHT - 56;
  y = drawSectionHeader(p5, y, "ส่วนที่ ๗ วิธีการใช้งานสถานีจากความถี่วิทยุด้วย DTMF", bold);
  const dtmfBoxH = 380;
  drawBox(p5, MARGIN_X, y, CONTENT_W, dtmfBoxH);

  const dtmfHint = [
    "(สถานีเชื่อมโยงผ่านโครงข่ายอื่นจำเป็นต้องมีวิธีการควบคุมและใช้งานสถานีจากความถี่วิทยุ ด้วย DTMF ซึ่งต้องแจ้งให้กับผู้ใช้งาน",
    "ทราบ ตัวอย่างที่ใช้งานกันโดยทั่วไป เช่น กด DTMF 0 เพื่อขอทราบสัญญาณเรียกขาน, กดหมายเลขสถานีปลายทางเพื่อเชื่อมต่อ,",
    "กด DTMF # เพื่อถอนการเชื่อมต่อกับสถานีอื่น)",
  ];
  let dy = y - 16;
  for (const h of dtmfHint) {
    p5.drawText(h, { x: MARGIN_X + 8, y: dy, size: 9, font: regular, color: GRAY });
    dy -= 14;
  }

  dy -= 10;
  const dtmfLines = wrapText(p.dtmfInstructions, regular, 10.5, CONTENT_W - 24).slice(0, 16);
  for (const ln of dtmfLines) {
    p5.drawText(ln, { x: MARGIN_X + 12, y: dy, size: 10.5, font: regular, color: BLACK });
    dy -= 18;
  }
  y -= dtmfBoxH + 24;

  y = drawSectionHeader(p5, y, "ส่วนที่ ๘ รับรองเอกสาร", bold);
  const certBoxH = 195;
  drawBox(p5, MARGIN_X, y, CONTENT_W, certBoxH);

  const certLines = [
    "ข้าพเจ้าเข้าใจและยินดีให้ความร่วมมือในการให้ข้อมูลเพิ่มเติม หากได้รับการร้องขอหรือการตรวจสอบการใช้งาน",
    "ความถี่ใกล้เคียง เพื่อการอนุญาตให้กับสถานีวิทยุสมัครเล่นอื่นๆ รวมถึงการร้องขอให้เปลี่ยนความถี่ในภายหลัง",
    "ที่ได้รับอนุญาต",
    "",
    "ขอรับรองว่าข้อมูลดังกล่าวข้างต้นและเอกสารประกอบการยื่นแบบคำขอนี้ เป็นความจริงทุกประการ",
  ];
  let cy5 = y - 20;
  for (const ln of certLines) {
    p5.drawText(ln, { x: MARGIN_X + 12, y: cy5, size: 10.5, font: regular, color: BLACK });
    cy5 -= 16;
  }

  const sigX = MARGIN_X + 215;
  p5.drawText("ลงชื่อ .........................................................................", {
    x: sigX,
    y: y - 122,
    size: 10.5,
    font: regular,
    color: BLACK,
  });
  p5.drawText(`( ${p.applicantName} )`, {
    x: sigX + 36,
    y: y - 142,
    size: 10.5,
    font: bold,
    color: BLACK,
  });
  p5.drawText(`สัญญาณเรียกขาน   ${p.applicantCallsign}`, {
    x: sigX,
    y: y - 162,
    size: 10.5,
    font: regular,
    color: BLACK,
  });
  p5.drawText(`วันที่   ${formatThaiBuddhistDate(p.submittedDateIso)}`, {
    x: sigX,
    y: y - 180,
    size: 10.5,
    font: regular,
    color: BLACK,
  });

  // =========================================================================
  // PAGE 6 — ส่วนที่ ๙ ส่วนของสมาคมวิทยุสมัครเล่น + ส่วนที่ ๑๐ บันทึกข้อความ
  // =========================================================================
  const p6 = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  drawFooter(p6, regular, "-๖-");

  y = A4_HEIGHT - 56;
  y = drawSectionHeader(p6, y, "ส่วนที่ ๙ ส่วนของสมาคมวิทยุสมัครเล่น", bold);
  y = drawLabeledRow(p6, y, 24, 175, "สมาคมวิทยุสมัครเล่นที่รับเอกสาร", a.associationName, regular, bold);
  y = drawLabeledRow(p6, y, 24, 175, "ชื่อผู้รับเอกสาร (ตัวบรรจง)", a.receiverName, regular, bold);
  y = drawLabeledRow(p6, y, 24, 175, "ลายมือชื่อ", "", regular, bold);
  y = drawLabeledRow(p6, y, 24, 175, "วันที่รับเอกสาร", a.receivedDate, regular, bold);

  const opinionH = 290;
  drawBox(p6, MARGIN_X, y, CONTENT_W, opinionH);
  p6.drawText("ความเห็น", { x: MARGIN_X + 8, y: y - 18, size: 10.5, font: bold, color: BLACK });
  const opinionLines = wrapText(a.opinion, regular, 10.5, CONTENT_W - 24).slice(0, 10);
  opinionLines.forEach((ln, idx) => {
    p6.drawText(ln, { x: MARGIN_X + 12, y: y - 38 - idx * 17, size: 10.5, font: regular, color: BLACK });
  });

  p6.drawText("ลงชื่อ .........................................................................", {
    x: sigX,
    y: y - 228,
    size: 10.5,
    font: regular,
    color: BLACK,
  });
  p6.drawText(
    a.signerName ? `( ${a.signerName} )` : "( ......................................................................... )",
    { x: sigX + 26, y: y - 248, size: 10.5, font: regular, color: BLACK },
  );
  p6.drawText(`วันที่   ${a.signedDate || "....................................................."}`, {
    x: sigX,
    y: y - 268,
    size: 10.5,
    font: regular,
    color: BLACK,
  });
  y -= opinionH + 22;

  y = drawSectionHeader(p6, y, "ส่วนที่ ๑๐ บันทึกข้อความ", bold);
  const memoH = 210;
  drawBox(p6, MARGIN_X, y, CONTENT_W, memoH);
  const memoLines = wrapText(a.memo, regular, 10.5, CONTENT_W - 24).slice(0, 10);
  memoLines.forEach((ln, idx) => {
    p6.drawText(ln, { x: MARGIN_X + 12, y: y - 22 - idx * 18, size: 10.5, font: regular, color: BLACK });
  });

  return pdfDoc.save();
}
