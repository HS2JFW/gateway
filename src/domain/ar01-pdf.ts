import fs from "fs";
import puppeteer from "puppeteer-core";
import { renderAr01Html } from "./ar01-html";
import type { StationApplicationRecord } from "./ar01-types";

function resolveChromiumExecutable(): string {
  const candidates = [
    process.env.CHROMIUM_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    // Linux / Alpine Docker
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    // Windows local dev
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    // macOS
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter((p): p is string => Boolean(p && p.trim()));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    "ไม่พบ Chromium/Chrome สำหรับสร้าง PDF (กรุณาตั้งค่า CHROMIUM_PATH หรือติดตั้ง chromium ใน Docker)",
  );
}

/**
 * Generates the official 6-page NBTC AR-01 (คท.0-566/00) PDF via Headless Chromium
 * so Thai OpenType GPOS vowels and tone marks are shaped accurately by HarfBuzz.
 */
export async function generateAr01Pdf(
  record: StationApplicationRecord,
): Promise<Uint8Array> {
  const html = renderAr01Html(record);
  const executablePath = resolveChromiumExecutable();

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--font-render-hinting=none",
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });

    return new Uint8Array(pdfBuffer);
  } finally {
    await browser.close();
  }
}
