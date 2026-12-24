import fs from "fs";
import path from "path";
import { getAssociationAssetsDataDir } from "@/data/data-dir";
import {
  APPLICATION_STATUS_LABELS,
  AUDIT_ACTION_LABELS,
  formatAuditShortTimestamp,
  formatThaiBuddhistDate,
  type ApplicationEvent,
  type StationApplicationRecord,
} from "./ar01-types";
import { computeApplicationIntegrityHash } from "./ar01-integrity";

export interface Ar01PdfRenderMeta {
  events?: ApplicationEvent[];
  verifyUrl?: string;
  qrSvg?: string;
  integrityHash?: string;
  osmMap?: OsmStaticMapData | null;
}
import {
  computeAnalyticalPropagation,
  type PropagationEstimate,
} from "./rf-propagation";
import { haversineKm } from "./maidenhead";
import { latLngToWorldPx, type OsmStaticMapData } from "./osm-static-map";

let cachedFontCss: string | null = null;

function getEmbeddedSarabunCss(): string {
  if (cachedFontCss) return cachedFontCss;
  const fontDir = path.join(process.cwd(), "public", "fonts");
  const regularB64 = fs
    .readFileSync(path.join(fontDir, "Sarabun-Regular.ttf"))
    .toString("base64");
  const boldB64 = fs
    .readFileSync(path.join(fontDir, "Sarabun-Bold.ttf"))
    .toString("base64");

  cachedFontCss = `
    @font-face {
      font-family: 'SarabunEmbedded';
      src: url('data:font/ttf;base64,${regularB64}') format('truetype');
      font-weight: 400;
      font-style: normal;
    }
    @font-face {
      font-family: 'SarabunEmbedded';
      src: url('data:font/ttf;base64,${boldB64}') format('truetype');
      font-weight: 700;
      font-style: normal;
    }
  `;
  return cachedFontCss;
}

function loadAssociationAssetDataUri(fileName: string | null | undefined): string {
  const clean = fileName ? path.basename(fileName.trim()) : "";
  if (!clean) return "";
  try {
    const filePath = path.join(getAssociationAssetsDataDir(), clean);
    if (!fs.existsSync(filePath)) return "";
    const ext = path.extname(clean).toLowerCase();
    const mime =
      ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".webp"
          ? "image/webp"
          : "image/png";
    const b64 = fs.readFileSync(filePath).toString("base64");
    return `data:${mime};base64,${b64}`;
  } catch {
    return "";
  }
}

function esc(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escMultiline(value: string | null | undefined): string {
  return esc(value).replace(/\r?\n/g, "<br/>");
}

function chk(checked: boolean): string {
  if (checked) {
    return `<span class="chk chk-on"><svg viewBox="0 0 12 12" width="10" height="10"><path d="M2 6.2 L4.8 9.2 L10.2 2.5" fill="none" stroke="#0d47a1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
  }
  return `<span class="chk"></span>`;
}

function buildAuditTrailSummary(
  record: StationApplicationRecord,
  events: ApplicationEvent[],
): string {
  const workflowEvents = events
    .filter((ev) => !ev.action.endsWith("_skipped") && !ev.action.endsWith("_failed"))
    .slice()
    .reverse(); // chronological order

  if (workflowEvents.length === 0) {
    return `${formatAuditShortTimestamp(record.createdAt)} ยื่นแบบคำขอ AR-01`;
  }

  // Keep up to the 5 most recent workflow events so the footer stays crisp on 1–2 lines
  const compact = workflowEvents.slice(-5);
  return compact
    .map((ev) => {
      const label = AUDIT_ACTION_LABELS[ev.action] ?? ev.action;
      return `${formatAuditShortTimestamp(ev.createdAt)} ${label}`;
    })
    .join(" → ");
}

function pageFooter(
  pageNumThai: string | undefined,
  auditHeader: string,
  auditTrailLine: string,
): string {
  const topNum = pageNumThai
    ? `<div class="page-num">${esc(pageNumThai)}</div>`
    : "";
  return `
    ${topNum}
    <div class="doc-footer">
      <div class="footer-audit">
        <div class="footer-audit-meta">${esc(auditHeader)}</div>
        <div class="footer-audit-trail">Audit Trail: ${esc(auditTrailLine)}</div>
      </div>
      <div class="footer-official">
        <div class="footer-title">แบบคำขออนุญาตตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่น (แบบ AR-01)</div>
        <div class="footer-code">คท.0-566/00</div>
      </div>
    </div>
  `;
}

function renderPropagationOnOsmMap(
  est: PropagationEstimate,
  callsign: string,
  osmMap: OsmStaticMapData,
): string {
  const { width, height, zoom, topLeftWorldX, topLeftWorldY, centerPxX, centerPxY, metersPerPixel, tiles } =
    osmMap;

  const projectPoint = (lat: number, lng: number) => {
    const pt = latLngToWorldPx(lat, lng, zoom);
    return {
      x: pt.x - topLeftWorldX,
      y: pt.y - topLeftWorldY,
    };
  };

  // Contour polygons (outer -> inner)
  const polygons = est.tiers
    .map((tier) => {
      const pts = tier.polygon
        .map(([lng, lat]) => {
          const p = projectPoint(lat, lng);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(" ");
      return `<polygon points="${pts}" fill="${tier.color}" fill-opacity="${Math.min(0.42, tier.fillOpacity + 0.08)}" stroke="${tier.color}" stroke-width="1.8" />`;
    })
    .join("");

  // Subtle range ring for outer max radius & half radius
  const maxKm = Math.max(5, est.tiers[0]?.maxRadiusKm ?? 20);
  const outerPx = (maxKm * 1000) / metersPerPixel;
  const halfPx = outerPx / 2;

  // Nice scale bar (e.g. 5, 10, 20, 50 km)
  const targetScaleKm = (90 * metersPerPixel) / 1000;
  const niceSteps = [1, 2, 5, 10, 20, 25, 50, 100];
  const scaleKm =
    niceSteps.find((s) => s >= targetScaleKm) ?? Math.round(targetScaleKm);
  const scaleBarPx = Math.round((scaleKm * 1000) / metersPerPixel);

  const tileImgs = tiles
    .map(
      (t) =>
        `<img src="${t.dataUri}" alt="" style="position:absolute;left:${t.leftPx}px;top:${t.topPx}px;width:256px;height:256px;display:block;pointer-events:none;" />`,
    )
    .join("");

  return `
    <div style="position: relative; width: ${width}px; height: ${height}px; margin: 0 auto; overflow: hidden; border: 1px solid #94a3b8; border-radius: 6px; background: #e2e8f0;">
      ${tileImgs}
      <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="position: absolute; inset: 0; display: block;">
        <circle cx="${centerPxX}" cy="${centerPxY}" r="${outerPx.toFixed(1)}" fill="none" stroke="#1e293b" stroke-width="0.9" stroke-dasharray="4 3" opacity="0.55" />
        <circle cx="${centerPxX}" cy="${centerPxY}" r="${halfPx.toFixed(1)}" fill="none" stroke="#1e293b" stroke-width="0.8" stroke-dasharray="3 3" opacity="0.45" />
        ${polygons}
        <circle cx="${centerPxX}" cy="${centerPxY}" r="5.5" fill="#dc2626" stroke="#ffffff" stroke-width="2" />
        <rect x="${(centerPxX + 8).toFixed(1)}" y="${(centerPxY - 10).toFixed(1)}" width="${Math.max(54, callsign.length * 7.5 + 12)}" height="18" rx="4" fill="#0f172a" fill-opacity="0.82" />
        <text x="${(centerPxX + 14).toFixed(1)}" y="${(centerPxY + 2.5).toFixed(1)}" font-size="10.5" font-weight="700" fill="#ffffff">${esc(callsign)}</text>
        <!-- North Arrow -->
        <g transform="translate(${width - 28}, 22)">
          <circle cx="0" cy="0" r="13" fill="#ffffff" fill-opacity="0.88" stroke="#94a3b8" stroke-width="0.8" />
          <polygon points="0,-9 4,3 0,0 -4,3" fill="#dc2626" />
          <text x="0" y="10" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0f172a">N</text>
        </g>
        <!-- Scale Bar -->
        <g transform="translate(12, ${height - 20})">
          <rect x="-4" y="-12" width="${scaleBarPx + 42}" height="20" rx="3" fill="#ffffff" fill-opacity="0.85" />
          <line x1="0" y1="2" x2="${scaleBarPx}" y2="2" stroke="#0f172a" stroke-width="2" />
          <line x1="0" y1="-2" x2="0" y2="3" stroke="#0f172a" stroke-width="1.5" />
          <line x1="${scaleBarPx}" y1="-2" x2="${scaleBarPx}" y2="3" stroke="#0f172a" stroke-width="1.5" />
          <text x="${scaleBarPx + 5}" y="5" font-size="9.5" font-weight="700" fill="#0f172a">${scaleKm} กม.</text>
        </g>
      </svg>
      <div style="position: absolute; right: 6px; bottom: 4px; background: rgba(255,255,255,0.82); padding: 1px 5px; border-radius: 3px; font-size: 8px; color: #334155;">
        &copy; OpenStreetMap contributors
      </div>
    </div>
  `;
}

function renderPolarPropagationSvg(est: PropagationEstimate): string {
  if (!est.valid || est.tiers.length === 0) {
    return `<div class="muted center" style="padding: 40px 0;">ไม่สามารถสร้างแผนภูมิได้ (ไม่มีพิกัดที่ตั้งสถานี)</div>`;
  }

  const size = 310;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 118;
  const maxKm = Math.max(5, est.tiers[0]?.maxRadiusKm ?? 20);
  const scale = maxR / maxKm;

  const rings = [0.33, 0.66, 1.0].map((frac) => {
    const r = maxR * frac;
    const kmLabel = (maxKm * frac).toFixed(0);
    return `
      <circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="none" stroke="#cbd5e1" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${cx + 4}" y="${(cy - r + 11).toFixed(1)}" font-size="9" fill="#64748b">${kmLabel} กม.</text>
    `;
  });

  const polygons = est.tiers.map((tier) => {
    const pts = tier.polygon
      .slice(0, -1)
      .map(([lng, lat], idx) => {
        const bearingDeg = (idx * 360) / (tier.polygon.length - 1);
        const distKm = haversineKm(
          { lat: est.latitude, lng: est.longitude },
          { lat, lng },
        );
        const rad = ((bearingDeg - 90) * Math.PI) / 180;
        const x = cx + Math.cos(rad) * Math.min(maxR, distKm * scale);
        const y = cy + Math.sin(rad) * Math.min(maxR, distKm * scale);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    return `<polygon points="${pts}" fill="${tier.color}" fill-opacity="${tier.fillOpacity + 0.08}" stroke="${tier.color}" stroke-width="1.5"/>`;
  });

  return `
    <svg viewBox="0 0 ${size} ${size}" width="290" height="290" style="display:block; margin: 0 auto;">
      <line x1="${cx}" y1="${cy - maxR - 10}" x2="${cx}" y2="${cy + maxR + 10}" stroke="#e2e8f0" stroke-width="1"/>
      <line x1="${cx - maxR - 10}" y1="${cy}" x2="${cx + maxR + 10}" y2="${cy}" stroke="#e2e8f0" stroke-width="1"/>
      ${rings.join("")}
      ${polygons.join("")}
      <circle cx="${cx}" cy="${cy}" r="4" fill="#dc2626" stroke="#fff" stroke-width="1.5"/>
      <text x="${cx}" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="#1e293b">N (0°)</text>
      <text x="${cx}" y="${size - 6}" text-anchor="middle" font-size="10" fill="#475569">S (180°)</text>
      <text x="${size - 8}" y="${cy + 4}" text-anchor="end" font-size="10" fill="#475569">E (90°)</text>
      <text x="8" y="${cy + 4}" text-anchor="start" font-size="10" fill="#475569">W (270°)</text>
    </svg>
  `;
}

/**
 * Renders the official 7-page A4 NBTC AR-01 (คท.0-566/00) HTML document
 * (Pages 1-6 official form + Page 7 RF Propagation Estimate Appendix).
 */
export function renderAr01Html(
  record: StationApplicationRecord,
  meta: Ar01PdfRenderMeta = {},
): string {
  const { payload: p, association: a } = record;
  const fontCss = getEmbeddedSarabunCss();
  const rfEst = computeAnalyticalPropagation(p);
  const integrityHash = meta.integrityHash || computeApplicationIntegrityHash(record);
  const auditHeader = `Ref: ${record.referenceCode} | Hash: ${integrityHash} | สถานะ: ${APPLICATION_STATUS_LABELS[record.status]}`;
  const auditTrailLine = buildAuditTrailSummary(record, meta.events ?? []);
  const renderFooter = (pageNumThai?: string) =>
    pageFooter(pageNumThai, auditHeader, auditTrailLine);

  const stAddr = p.sameAddressAsApplicant
    ? { addressLine: "", subdistrict: "", district: "", province: "", postalCode: "" }
    : p.stationAddress;

  const rxAnt = p.sameTxRxAntenna
    ? {
        pattern: "",
        description: "",
        azimuthDeg: "",
        gainDbd: "",
        heightMeters: "",
        feedlineType: "",
        feedlineLength: "",
      }
    : p.rxAntenna;

  const renderCoordinatorTable = (
    title: string,
    coord: StationApplicationRecord["payload"]["coordinator1"],
  ) => {
    const mins: [number, string][] = [
      [5, "๕"],
      [10, "๑๐"],
      [15, "๑๕"],
      [20, "๒๐"],
      [25, "๒๕"],
      [30, "๓๐"],
    ];
    return `
      <table class="form-table" style="margin-top: 8px;">
        <tr>
          <td colspan="7" class="sub-hdr">${esc(title)}</td>
        </tr>
        <tr>
          <td style="width: 46%;">เวลาที่สามารถใช้ในการปิดสถานี (นาที)</td>
          ${mins
            .map(([val, thai]) => {
              const active = coord.responseMinutes === val;
              return `<td class="center ${active ? "min-selected" : ""}" style="width: 9%;">${active ? "✓ " : ""}${thai}</td>`;
            })
            .join("")}
        </tr>
        <tr>
          <td>ชื่อ - นามสกุล</td>
          <td colspan="6" class="val">${esc(coord.fullName)}</td>
        </tr>
        <tr>
          <td>สัญญาณเรียกขาน</td>
          <td colspan="6" class="val">${esc(coord.callsign)}</td>
        </tr>
        <tr>
          <td>หมายเลขโทรศัพท์เคลื่อนที่</td>
          <td colspan="6" class="val">${esc(coord.mobilePhone)}</td>
        </tr>
      </table>
    `;
  };

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <style>
    ${fontCss}
    @page {
      size: A4 portrait;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: 'SarabunEmbedded', sans-serif;
      font-size: 13.5px;
      line-height: 1.45;
      color: #111;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      position: relative;
      width: 210mm;
      height: 297mm;
      padding: 16mm 16mm 22mm 16mm;
      page-break-after: always;
      break-after: page;
      overflow: hidden;
    }
    .page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .page-num {
      position: absolute;
      top: 8mm;
      left: 0;
      right: 0;
      text-align: center;
      font-size: 13.5px;
    }
    .doc-footer {
      position: absolute;
      bottom: 6mm;
      left: 16mm;
      right: 16mm;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 10px;
      border-top: 0.5px solid #cbd5e1;
      padding-top: 3px;
    }
    .footer-audit {
      flex: 1;
      min-width: 0;
      text-align: left;
      font-size: 8px;
      line-height: 1.3;
      color: #475569;
    }
    .footer-audit-meta {
      font-weight: 700;
      color: #334155;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .footer-audit-trail {
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    .footer-official {
      flex-shrink: 0;
      text-align: right;
    }
    .footer-title {
      font-size: 10.5px;
      color: #444;
    }
    .footer-code {
      font-size: 12px;
      font-weight: 700;
      color: #111;
    }
    table.form-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    table.form-table td, table.form-table th {
      border: 1px solid #333;
      padding: 4px 7px;
      vertical-align: middle;
      word-wrap: break-word;
    }
    .sec-hdr {
      background: #f1f4f8;
      font-weight: 700;
      font-size: 14px;
      padding: 5px 8px !important;
    }
    .sub-hdr {
      background: #f8fafc;
      font-weight: 700;
      font-size: 13px;
    }
    .val {
      font-weight: 700;
      color: #0f172a;
    }
    .muted {
      color: #555;
      font-size: 12px;
    }
    .center {
      text-align: center;
    }
    .min-selected {
      background: #dbeafe;
      color: #0d47a1;
      font-weight: 700;
    }
    .chk {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 13px;
      height: 13px;
      border: 1px solid #222;
      vertical-align: -2px;
      margin-right: 6px;
      background: #fff;
    }
    .chk-on {
      border-color: #0d47a1;
      background: #eff6ff;
    }
    .bullet-list {
      margin: 4px 0 0 18px;
      padding: 0;
    }
    .bullet-list li {
      margin-bottom: 2px;
    }
    .sub-list {
      list-style: none;
      margin: 2px 0 2px 18px;
      padding: 0;
    }
    .opt-line {
      margin: 3px 0;
    }
    .indent-1 {
      padding-left: 16px;
    }
    .indent-2 {
      padding-left: 34px;
    }
    .sig-block {
      margin-left: 44%;
      margin-top: 22px;
      line-height: 1.85;
    }
  </style>
</head>
<body>

  <!-- ==================== PAGE 1 ==================== -->
  <section class="page">
    ${renderFooter()}
    <table class="form-table" style="margin-bottom: 14px;">
      <tr>
        <td rowspan="2" class="center" style="width: 18%;">
          <div style="font-size: 22px; font-weight: 700; color: #b91c1c; letter-spacing: 0.5px;">กสทช.</div>
          <div style="font-size: 10px; color: #555;">สำนักงาน กสทช.</div>
        </td>
        <td rowspan="2" class="center" style="width: 54%;">
          <div style="font-size: 17px; font-weight: 700;">แบบคำขออนุญาต</div>
          <div style="font-size: 15px; font-weight: 700;">ตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่น</div>
        </td>
        <td class="center" style="width: 28%; font-weight: 700; font-size: 14px; background: #f8fafc;">
          แบบ AR-01
        </td>
      </tr>
      <tr>
        <td style="font-size: 11px; line-height: 1.5;">
          <div class="center" style="font-weight: 700;">สำหรับเจ้าหน้าที่</div>
          <div>เอกสารเลขที่ <span class="val">${esc(a.documentNumber || record.referenceCode)}</span></div>
          <div>วันที่ <span class="val">${esc(a.documentDate || formatThaiBuddhistDate(p.submittedDateIso))}</span></div>
        </td>
      </tr>
    </table>

    <table class="form-table">
      <tr>
        <td class="sec-hdr">ส่วนที่ ๑ การเก็บรักษาข้อมูล</td>
      </tr>
      <tr>
        <td style="padding: 10px 12px;">
          <div>ข้อมูลที่เก็บรวบรวมในแบบฟอร์มนี้ ประกอบด้วย</div>
          <ul class="bullet-list">
            <li>ชื่อ และสัญญาณเรียกขาน</li>
            <li>สำเนาใบอนุญาตพนักงานวิทยุสมัครเล่น</li>
            <li>ที่อยู่ทางไปรษณีย์ หมายเลขโทรศัพท์ E-mail และ Web site</li>
            <li>ข้อมูลที่เกี่ยวข้องกับคุณสมบัติของสถานีต่างๆ ได้แก่
              <ul class="sub-list">
                <li>- จังหวัดที่ตั้ง</li>
                <li>- ประเภทของสถานี</li>
                <li>- เหตุผลที่ขอรับอนุญาต</li>
                <li>- ย่านความถี่ที่ขอรับอนุญาต</li>
                <li>- ตำแหน่งที่ตั้งของสถานี</li>
                <li>- ข้อมูลระบบเครื่องรับ-ส่ง และสายอากาศ</li>
                <li>- ผู้ประสานงานกรณีต้องการปิดการใช้งาน (Closedown)</li>
                <li>- แผนภูมิคาดการณ์การแพร่กระจายคลื่นของสถานี พร้อมรายละเอียด</li>
              </ul>
            </li>
          </ul>
        </td>
      </tr>
      <tr>
        <td style="padding: 10px 12px;">
          <div>
            ข้อมูลดังกล่าวจะถูกส่งมายังสำนักงาน กสทช. เพื่อประกอบการพิจารณาอนุญาต ดังนั้น สมาคมวิทยุสมัครเล่นที่ทำหน้าที่บริหารสถานีวิทยุสมัครเล่นควบคุมข่ายจะเก็บข้อมูลดังต่อไปนี้ไว้เพื่อการบริหารจัดการภายใน และเป็นการให้ข้อมูลที่จำเป็นกับผู้ใช้งาน ซึ่งข้อมูลเหล่านี้จะถูกเปิดเผยผ่าน Website ที่จัดทำขึ้น
          </div>
          <ul class="bullet-list">
            <li>สัญญาณเรียกขานของสถานี</li>
            <li>ความถี่ที่ใช้งาน</li>
            <li>วิธีการใช้งานสถานี</li>
            <li>ชื่อและสัญญาณเรียกขานของผู้รับใบอนุญาต</li>
          </ul>
        </td>
      </tr>
      <tr>
        <td style="padding: 10px 12px;">
          <div style="font-weight: 700;">
            กรุณาทำเครื่องหมาย ✓ สำหรับแจ้งความประสงค์เกี่ยวกับการให้แสดงตำแหน่งที่แท้จริงของที่ตั้งของสถานี
          </div>
          <div class="muted" style="margin-bottom: 10px;">
            (สำนักงาน กสทช. หรือสมาคมวิทยุสมัครเล่นที่ทำหน้าที่บริหารสถานีวิทยุสมัครเล่นควบคุมข่าย จะแสดงตำแหน่งที่ตั้งของสถานีที่แท้จริงของสถานี ยกเว้นท่านจะกำหนดเป็นอย่างอื่น)
          </div>
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="border: none; text-align: center; width: 50%; font-weight: 700; font-size: 14px;">
                ${chk(p.locationConsent === "agree")} เห็นด้วย
              </td>
              <td style="border: none; text-align: center; width: 50%; font-weight: 700; font-size: 14px;">
                ${chk(p.locationConsent === "disagree")} ไม่เห็นด้วย/ปกปิด
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding: 8px 12px;">
          <div style="font-weight: 700; text-decoration: underline;">หมายเหตุ</div>
          <div>หากเห็นด้วยกับการแสดงผลตำแหน่งที่แท้จริง สามารถร้องขอให้ยกเลิกได้ภายหลัง</div>
        </td>
      </tr>
    </table>
  </section>

  <!-- ==================== PAGE 2 ==================== -->
  <section class="page">
    ${renderFooter("-๒-")}
    <table class="form-table" style="margin-bottom: 14px;">
      <tr><td colspan="4" class="sec-hdr">ส่วนที่ ๒ ข้อมูลผู้ขอรับอนุญาต</td></tr>
      <tr>
        <td style="width: 24%;">ชื่อ - นามสกุล</td>
        <td colspan="3" class="val">${esc(p.applicantName)}</td>
      </tr>
      <tr>
        <td>สัญญาณเรียกขาน (Call sign)</td>
        <td colspan="3" class="val">${esc(p.applicantCallsign)}</td>
      </tr>
      <tr>
        <td>ที่อยู่</td>
        <td colspan="3" class="val">${esc(p.applicantAddress.addressLine)}</td>
      </tr>
      <tr>
        <td style="width: 16%;">ตำบล</td>
        <td style="width: 34%;" class="val">${esc(p.applicantAddress.subdistrict)}</td>
        <td style="width: 16%;">อำเภอ</td>
        <td style="width: 34%;" class="val">${esc(p.applicantAddress.district)}</td>
      </tr>
      <tr>
        <td>จังหวัด</td>
        <td class="val">${esc(p.applicantAddress.province)}</td>
        <td>รหัสไปรษณีย์</td>
        <td class="val">${esc(p.applicantAddress.postalCode)}</td>
      </tr>
      <tr>
        <td colspan="4" class="sub-hdr">หมายเลขโทรศัพท์ที่ติดต่อได้</td>
      </tr>
      <tr>
        <td>โทรศัพท์บ้าน</td>
        <td class="val">${esc(p.homePhone)}</td>
        <td>โทรศัพท์เคลื่อนที่</td>
        <td class="val">${esc(p.mobilePhone)}</td>
      </tr>
      <tr>
        <td>E-mail</td>
        <td colspan="3" class="val">${esc(p.email)}</td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td colspan="2" class="sec-hdr">ส่วนที่ ๓ ข้อมูลการให้บริการ</td></tr>
      <tr>
        <td style="width: 28%;">จังหวัดที่ตั้งของสถานี</td>
        <td class="val">${esc(p.stationProvince)}</td>
      </tr>
      <tr>
        <td colspan="2" style="padding: 8px 10px;">
          <div style="font-weight: 700; margin-bottom: 4px;">ประเภทของสถานี (กรุณาทำเครื่องหมาย ✓ ในช่อง □)</div>
          <div class="indent-1">• สถานีชนิดเสียงพูดแบบ Simplex Analog Voice Gateway</div>
          <div class="opt-line indent-2">${chk(p.stationType === "echolink")} EchoLink</div>
          <div class="opt-line indent-2">${chk(p.stationType === "allstarlink")} AllStarLink</div>
          <div class="indent-1" style="margin-top: 4px;">• สถานีชนิดเสียงพูดแบบ Simplex Digital Voice Gateway</div>
          <div class="opt-line indent-2">${chk(p.stationType === "dstar")} D-STAR (Digital Smart Technologies for Amateur Radio)</div>
          <div class="opt-line indent-2">${chk(p.stationType === "dmr")} DMR (Digital Mobile Radio)</div>
          <div class="opt-line indent-2">${chk(p.stationType === "wires")} WIRES (Wide-coverage Internet Repeater Enhancement System)</div>
          <div class="opt-line indent-1" style="margin-top: 6px;">${chk(p.stationType === "rf_repeater_link")} สถานีทวนสัญญาณเชื่อมโยงผ่านอินเทอร์เน็ต (RF Repeater Link)</div>
        </td>
      </tr>
      <tr>
        <td colspan="2" style="padding: 8px 10px;">
          <div style="font-weight: 700; margin-bottom: 4px;">เหตุผลที่ขอรับอนุญาต (กรุณาทำเครื่องหมาย ✓ ในช่อง □)</div>
          <div class="opt-line indent-1">${chk(p.reason === "new")} ขออนุญาตใหม่</div>
          <div class="opt-line indent-1">${chk(p.reason === "renewal")} ขออนุญาต กรณีใบอนุญาตเดิมหมดอายุ</div>
          <div class="opt-line indent-1">${chk(p.reason === "relocate")} ขอย้ายสถานที่ติดตั้ง</div>
          <div class="opt-line indent-1">${chk(p.reason === "change_frequency")} ขอเปลี่ยนแปลงความถี่ใช้งาน</div>
          <div class="opt-line indent-1">${chk(p.reason === "cancel")} แจ้งยกเลิกการใช้งาน</div>
        </td>
      </tr>
      <tr>
        <td colspan="2" style="padding: 8px 10px;">
          <div style="font-weight: 700; margin-bottom: 4px;">ย่านความถี่ที่ขอรับอนุญาต (กรุณาทำเครื่องหมาย ✓ ในช่อง □)</div>
          <div class="opt-line indent-1">${chk(p.frequencyBands.includes("10m_28mhz"))} ๑๐ เมตร (28 MHz)</div>
          <div class="opt-line indent-1">${chk(p.frequencyBands.includes("2m_144mhz"))} ๒ เมตร (144 MHz)</div>
        </td>
      </tr>
      <tr><td colspan="2" class="sub-hdr">ความถี่ที่คาดว่าจะใช้งาน</td></tr>
      <tr>
        <td>ความถี่ที่ ๑</td>
        <td class="val">${esc(p.expectedFrequency1)}</td>
      </tr>
      <tr>
        <td>ความถี่ที่ ๒</td>
        <td class="val">${esc(p.expectedFrequency2)}</td>
      </tr>
    </table>
  </section>

  <!-- ==================== PAGE 3 ==================== -->
  <section class="page">
    ${renderFooter("-๓-")}
    <table class="form-table" style="margin-bottom: 12px;">
      <tr><td colspan="4" class="sec-hdr">ส่วนที่ ๔ ตำแหน่งที่ตั้งสถานี</td></tr>
      <tr>
        <td colspan="4" class="sub-hdr">ตำแหน่งตาม WGS84 ให้กรอกข้อมูลเป็นแบบทศนิยม (Decimal) เช่น 13.123456, 100.123456</td>
      </tr>
      <tr>
        <td style="width: 24%;">Latitude</td>
        <td colspan="3" class="val">${esc(p.latitude)}</td>
      </tr>
      <tr>
        <td>Longitude</td>
        <td colspan="3" class="val">${esc(p.longitude)}</td>
      </tr>
      <tr>
        <td colspan="2">IARU Grid locator (ความละเอียด ๖ หลัก เช่น OK03AA)</td>
        <td colspan="2" class="val">${esc(p.gridLocator)}</td>
      </tr>
      <tr>
        <td colspan="4" style="padding: 6px 10px;">
          <div style="font-weight: 700;">สถานที่ตั้งสถานี (กรุณาทำเครื่องหมาย ✓ ในช่อง □)</div>
          <div class="opt-line indent-1">${chk(p.sameAddressAsApplicant)} ที่เดียวกับที่อยู่ของผู้ขอรับอนุญาต</div>
          <div class="opt-line indent-1">${chk(!p.sameAddressAsApplicant)} ที่อื่น กรุณากรอกรายละเอียด</div>
        </td>
      </tr>
      <tr>
        <td>ที่อยู่</td>
        <td colspan="3" class="val">${esc(stAddr.addressLine)}</td>
      </tr>
      <tr>
        <td style="width: 16%;">ตำบล</td>
        <td style="width: 34%;" class="val">${esc(stAddr.subdistrict)}</td>
        <td style="width: 16%;">อำเภอ</td>
        <td style="width: 34%;" class="val">${esc(stAddr.district)}</td>
      </tr>
      <tr>
        <td>จังหวัด</td>
        <td class="val">${esc(stAddr.province)}</td>
        <td>รหัสไปรษณีย์</td>
        <td class="val">${esc(stAddr.postalCode)}</td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td colspan="4" class="sec-hdr">ส่วนที่ ๕ ข้อมูลอุปกรณ์</td></tr>
      <tr>
        <td colspan="4">${chk(p.sameTxRxTransceiver)} เครื่องวิทยุคมนาคม ภาคส่งและภาครับ เครื่องเดียวกัน (ให้กรอกเฉพาะเครื่องวิทยุคมนาคม - ภาคส่ง)</td>
      </tr>
      <tr><td colspan="4" class="sub-hdr">เครื่องวิทยุคมนาคม - ภาคส่ง</td></tr>
      <tr>
        <td style="width: 18%;">ตราอักษร</td>
        <td style="width: 32%;" class="val">${esc(p.txBrand)}</td>
        <td style="width: 14%;">รุ่น</td>
        <td style="width: 36%;" class="val">${esc(p.txModel)}</td>
      </tr>
      <tr>
        <td colspan="2">กำลังส่งของเครื่องส่ง (วัตต์)</td>
        <td colspan="2" class="val">${esc(p.txPowerWatts)}</td>
      </tr>
      <tr><td colspan="4" class="sub-hdr">เครื่องวิทยุคมนาคม - ภาครับ</td></tr>
      <tr>
        <td>ตราอักษร</td>
        <td class="val">${esc(p.sameTxRxTransceiver ? "" : p.rxBrand)}</td>
        <td>รุ่น</td>
        <td class="val">${esc(p.sameTxRxTransceiver ? "" : p.rxModel)}</td>
      </tr>
      <tr>
        <td colspan="2">เป็นเครื่องที่รองรับการใช้งาน FM Narrow หรือไม่</td>
        <td>${chk(p.supportsFmNarrow === "yes")} รองรับ</td>
        <td>${chk(p.supportsFmNarrow === "no")} ไม่รองรับ</td>
      </tr>
      <tr>
        <td colspan="2">เป็นเครื่องที่รองรับการใช้งาน CTCSS หรือไม่</td>
        <td>${chk(p.supportsCtcss === "yes")} รองรับ</td>
        <td>${chk(p.supportsCtcss === "no")} ไม่รองรับ</td>
      </tr>
      <tr>
        <td colspan="2">เป็นเครื่องที่รองรับการใช้งาน DTMF หรือไม่</td>
        <td>
          <div class="opt-line">${chk(p.dtmfSupport === "hardware")} รองรับด้วย Hardware</div>
          <div class="opt-line">${chk(p.dtmfSupport === "software")} รองรับด้วย software</div>
        </td>
        <td>${chk(p.dtmfSupport === "no")} ไม่รองรับ</td>
      </tr>
      <tr><td colspan="4" class="sub-hdr">ข้อมูลสำหรับคำนวณกำลังส่ง</td></tr>
      <tr>
        <td colspan="4">${chk(p.sameTxRxAntenna)} ชนิดของสายอากาศ (ภาคส่งและภาครับ ต้นเดียวกันให้กรอกเฉพาะ ชนิดของสายอากาศ - ภาคส่ง)</td>
      </tr>
      <tr>
        <td colspan="4" style="padding: 8px 10px;">
          <div style="font-weight: 700;">ชนิดของสายอากาศ – ภาคส่ง (กรุณาทำเครื่องหมาย ✓ ในช่อง □)</div>
          <div style="margin: 4px 0 6px 16px;">
            <span style="margin-right: 24px;">${chk(p.txAntenna.pattern === "omni")} รอบตัว</span>
            <span style="margin-right: 24px;">${chk(p.txAntenna.pattern === "semi_omni")} กึ่งรอบตัว</span>
            <span>${chk(p.txAntenna.pattern === "directional")} ทิศทาง</span>
          </div>
          <div class="muted">อธิบายลักษณะสายอากาศเพิ่มเติม เช่น รุ่น บริษัทผู้ผลิต ลักษณะการติดตั้ง</div>
          <div class="val" style="min-height: 36px; margin-top: 3px;">${escMultiline(p.txAntenna.description)}</div>
        </td>
      </tr>
    </table>
  </section>

  <!-- ==================== PAGE 4 ==================== -->
  <section class="page">
    ${renderFooter("-๔-")}
    <table class="form-table" style="margin-bottom: 14px;">
      <tr>
        <td style="width: 36%;">ทิศทางของสายอากาศ (องศา) โดยทิศเหนือคือ ๐ องศา</td>
        <td colspan="3" class="val">${esc(p.txAntenna.azimuthDeg)}</td>
      </tr>
      <tr>
        <td>อัตราขยายของสายอากาศ (dBd)</td>
        <td colspan="3" class="val">${esc(p.txAntenna.gainDbd)}</td>
      </tr>
      <tr>
        <td>ความสูงจากระดับพื้นดิน (เมตร)</td>
        <td colspan="3" class="val">${esc(p.txAntenna.heightMeters)}</td>
      </tr>
      <tr>
        <td>ชนิดของสายนำสัญญาณ</td>
        <td style="width: 26%;" class="val">${esc(p.txAntenna.feedlineType)}</td>
        <td style="width: 14%;">ความยาว</td>
        <td style="width: 24%;" class="val">${esc(p.txAntenna.feedlineLength)}</td>
      </tr>
      <tr>
        <td colspan="4" style="padding: 8px 10px;">
          <div style="font-weight: 700;">ชนิดของสายอากาศ – ภาครับ (กรุณาทำเครื่องหมาย ✓ ในช่อง □)</div>
          <div style="margin: 4px 0 6px 16px;">
            <span style="margin-right: 24px;">${chk(rxAnt.pattern === "omni")} รอบตัว</span>
            <span style="margin-right: 24px;">${chk(rxAnt.pattern === "semi_omni")} กึ่งรอบตัว</span>
            <span>${chk(rxAnt.pattern === "directional")} ทิศทาง</span>
          </div>
          <div class="muted">อธิบายลักษณะสายอากาศเพิ่มเติม เช่น รุ่น บริษัทผู้ผลิต ลักษณะการติดตั้ง</div>
          <div class="val" style="min-height: 34px; margin-top: 3px;">${escMultiline(rxAnt.description)}</div>
        </td>
      </tr>
      <tr>
        <td>ทิศทางของสายอากาศ (องศา) โดยทิศเหนือคือ ๐ องศา</td>
        <td colspan="3" class="val">${esc(rxAnt.azimuthDeg)}</td>
      </tr>
      <tr>
        <td>อัตราขยายของสายอากาศ (dBd)</td>
        <td colspan="3" class="val">${esc(rxAnt.gainDbd)}</td>
      </tr>
      <tr>
        <td>ความสูงจากระดับพื้นดิน (เมตร)</td>
        <td colspan="3" class="val">${esc(rxAnt.heightMeters)}</td>
      </tr>
      <tr>
        <td>ชนิดของสายนำสัญญาณ</td>
        <td class="val">${esc(rxAnt.feedlineType)}</td>
        <td>ความยาว</td>
        <td class="val">${esc(rxAnt.feedlineLength)}</td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td class="sec-hdr">ส่วนที่ ๖ ข้อมูล ผู้ประสานงานกรณีต้องการปิดการใช้งาน (Closedown)</td></tr>
    </table>
    ${renderCoordinatorTable("ผู้ประสานงานที่ ๑", p.coordinator1)}
    ${renderCoordinatorTable("ผู้ประสานงานที่ ๒", p.coordinator2)}
  </section>

  <!-- ==================== PAGE 5 ==================== -->
  <section class="page">
    ${renderFooter("-๕-")}
    <table class="form-table" style="margin-bottom: 18px;">
      <tr><td class="sec-hdr">ส่วนที่ ๗ วิธีการใช้งานสถานีจากความถี่วิทยุด้วย DTMF</td></tr>
      <tr>
        <td style="padding: 12px; vertical-align: top; height: 125mm;">
          <div class="muted" style="margin-bottom: 10px;">
            (สถานีเชื่อมโยงผ่านโครงข่ายอื่นจำเป็นต้องมีวิธีการควบคุมและใช้งานสถานีจากความถี่วิทยุ ด้วย DTMF ซึ่งต้องแจ้งให้กับผู้ใช้งานทราบ ตัวอย่างที่ใช้งานกันโดยทั่วไป เช่น กด DTMF 0 เพื่อขอทราบสัญญาณเรียกขานและข้อมูลของสถานี, กด DTMF ตามด้วยหมายเลขของสถานีปลายทาง เป็นการเชื่อมต่อกับสถานีอื่น, กด DTMF # เพื่อถอนการเชื่อมต่อกับสถานีอื่น)
          </div>
          <div style="font-size: 14px; line-height: 1.75; white-space: pre-wrap;">${escMultiline(p.dtmfInstructions)}</div>
        </td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td class="sec-hdr">ส่วนที่ ๘ รับรองเอกสาร</td></tr>
      <tr>
        <td style="padding: 14px 16px;">
          <p style="margin: 0 0 10px 0;">
            ข้าพเจ้าเข้าใจและยินดีให้ความร่วมมือในการให้ข้อมูลเพิ่มเติม หากได้รับการร้องขอหรือการตรวจสอบการใช้งานความถี่ใกล้เคียง เพื่อการอนุญาตให้กับสถานีวิทยุสมัครเล่นอื่นๆ รวมถึงการร้องขอให้เปลี่ยนความถี่ในภายหลังที่ได้รับอนุญาต
          </p>
          <p style="margin: 0 0 18px 0;">
            ขอรับรองว่าข้อมูลดังกล่าวข้างต้นและเอกสารประกอบการยื่นแบบคำขอนี้ เป็นความจริงทุกประการ
          </p>
          <div style="display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 8px;">
            <div style="display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 0.75px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
              ${
                meta.qrSvg
                  ? `<div style="width: 24mm; height: 24mm; flex-shrink: 0;">${meta.qrSvg}</div>`
                  : ""
              }
              <div style="font-size: 9px; line-height: 1.35; color: #334155;">
                <div style="font-weight: 700; color: #0f172a;">QR ตรวจสอบย้อนกลับ</div>
                <div>Ref: ${esc(record.referenceCode)}</div>
                <div>Hash: ${esc(integrityHash)}</div>
                <div style="color: #64748b;">สแกนเพื่อยืนยันสถานะเอกสาร</div>
              </div>
            </div>

            <div class="sig-block" style="margin-top: 0; margin-left: 0;">
              <div style="position: relative; padding-top: ${p.applicantSignatureDataUrl ? "15mm" : "0"};">
                ${
                  p.applicantSignatureDataUrl
                    ? `<img src="${esc(p.applicantSignatureDataUrl)}" alt="ลายเซ็นผู้ขอรับอนุญาต" style="position: absolute; left: 32px; bottom: 4px; max-width: 44mm; max-height: 16mm; object-fit: contain;" />`
                    : ""
                }
                <div>ลงชื่อ ...........................................................................</div>
              </div>
              <div style="padding-left: 26px;">( <span class="val">${esc(p.applicantName)}</span> )</div>
              <div>สัญญาณเรียกขาน &nbsp;&nbsp;<span class="val">${esc(p.applicantCallsign)}</span></div>
              <div>วันที่ &nbsp;&nbsp;<span class="val">${esc(formatThaiBuddhistDate(p.submittedDateIso))}</span></div>
            </div>
          </div>
        </td>
      </tr>
    </table>
  </section>

  <!-- ==================== PAGE 6 ==================== -->
  <section class="page">
    ${renderFooter("-๖-")}
    <table class="form-table" style="margin-bottom: 18px;">
      <tr><td colspan="2" class="sec-hdr">ส่วนที่ ๙ ส่วนของสมาคมวิทยุสมัครเล่น</td></tr>
      <tr>
        <td style="width: 34%;">สมาคมวิทยุสมัครเล่นที่รับเอกสาร</td>
        <td class="val">${esc(a.associationName)}</td>
      </tr>
      <tr>
        <td>ชื่อผู้รับเอกสาร (ตัวบรรจง)</td>
        <td class="val">${esc(a.receiverName)}</td>
      </tr>
      <tr>
        <td>ลายมือชื่อ</td>
        <td style="height: 28px;"></td>
      </tr>
      <tr>
        <td>วันที่รับเอกสาร</td>
        <td class="val">${esc(formatThaiBuddhistDate(a.receivedDate))}</td>
      </tr>
      <tr>
        <td colspan="2" style="padding: 12px; vertical-align: top; height: 100mm;">
          <div style="font-weight: 700; margin-bottom: 8px;">ความเห็น</div>
          <div style="min-height: 44mm; line-height: 1.7;">${escMultiline(a.opinion)}</div>
          <div style="display: flex; align-items: flex-end; justify-content: flex-end; gap: 18px; margin-top: 8px;">
            ${
              loadAssociationAssetDataUri(a.associationStampFile)
                ? `<div style="flex-shrink: 0; display: flex; align-items: center; justify-content: center; width: 32mm; height: 32mm;">
                    <img src="${loadAssociationAssetDataUri(a.associationStampFile)}" alt="ตราประทับสมาคม" style="max-width: 32mm; max-height: 32mm; object-fit: contain; opacity: 0.92;" />
                  </div>`
                : ""
            }
            <div class="sig-block" style="margin-top: 0; margin-left: 0;">
              <div style="position: relative; padding-top: ${loadAssociationAssetDataUri(a.signerSignatureFile) ? "15mm" : "0"};">
                ${
                  loadAssociationAssetDataUri(a.signerSignatureFile)
                    ? `<img src="${loadAssociationAssetDataUri(a.signerSignatureFile)}" alt="ลายเซ็นผู้ลงนาม" style="position: absolute; left: 32px; bottom: 4px; max-width: 44mm; max-height: 16mm; object-fit: contain;" />`
                    : ""
                }
                <div>ลงชื่อ ...........................................................................</div>
              </div>
              <div style="padding-left: 24px;">( ${a.signerName ? `<span class="val">${esc(a.signerName)}</span>` : "....................................................................."} )</div>
              <div>วันที่ &nbsp;&nbsp;${a.signedDate ? `<span class="val">${esc(formatThaiBuddhistDate(a.signedDate))}</span>` : "............................................................"}</div>
            </div>
          </div>
        </td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td class="sec-hdr">ส่วนที่ ๑๐ บันทึกข้อความ</td></tr>
      <tr>
        <td style="padding: 12px; vertical-align: top; height: 70mm; line-height: 1.7;">
          ${escMultiline(a.memo)}
        </td>
      </tr>
    </table>
  </section>

  <!-- ==================== PAGE 7 — RF PROPAGATION APPENDIX ==================== -->
  <section class="page">
    ${renderFooter("-๗-")}
    <table class="form-table" style="margin-bottom: 12px;">
      <tr><td class="sec-hdr">ภาคผนวก — แผนภูมิคาดการณ์การแพร่กระจายคลื่นเบื้องต้น (Propagation Estimate)</td></tr>
      <tr>
        <td style="padding: 10px 12px;">
          <div style="font-size: 12px; color: #334155; margin-bottom: 6px;">
            คำนวณโดยระบบ GatewayMap จากข้อมูลเทคนิคในแบบ AR-01 (แบบจำลอง Okumura-Hata Suburban, ความสูงสายอากาศภาครับ 1.5 เมตร)
          </div>
          ${
            meta.osmMap
              ? renderPropagationOnOsmMap(rfEst, p.applicantCallsign, meta.osmMap)
              : renderPolarPropagationSvg(rfEst)
          }
          <div style="display: flex; justify-content: center; gap: 16px; margin-top: 8px; font-size: 11px;">
            ${rfEst.tiers
              .slice()
              .reverse()
              .map(
                (t) =>
                  `<span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${t.color};margin-right:4px;"></span>${esc(t.label)}: <strong>~${t.maxRadiusKm} กม.</strong></span>`,
              )
              .join("")}
          </div>
        </td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td colspan="4" class="sec-hdr">รายละเอียดพารามิเตอร์ RF Link Budget</td></tr>
      <tr>
        <td style="width: 28%;">สัญญาณเรียกขาน / จังหวัด</td>
        <td class="val" style="width: 22%;">${esc(p.applicantCallsign)} (${esc(p.stationProvince)})</td>
        <td style="width: 28%;">พิกัด / Grid Locator</td>
        <td class="val" style="width: 22%;">${esc(p.latitude)}, ${esc(p.longitude)} (${esc(p.gridLocator)})</td>
      </tr>
      <tr>
        <td>ความถี่ใช้งาน</td>
        <td class="val">${rfEst.frequencyMhz} MHz</td>
        <td>กำลังส่งเครื่องส่ง (TX Power)</td>
        <td class="val">${rfEst.txPowerWatts} W (${rfEst.txPowerDbm} dBm)</td>
      </tr>
      <tr>
        <td>สายนำสัญญาณ / ความยาว</td>
        <td class="val">${esc(rfEst.feedlineType)} (${rfEst.feedlineLengthM} ม.)</td>
        <td>ค่าสูญเสียรวม (Cable + Conn)</td>
        <td class="val">${(rfEst.feedlineLossDb + rfEst.connectorLossDb).toFixed(2)} dB</td>
      </tr>
      <tr>
        <td>อัตราขยายสายอากาศ</td>
        <td class="val">${rfEst.antennaGainDbd} dBd (${rfEst.antennaGainDbi} dBi)</td>
        <td>ความสูงสายอากาศ / ทิศทาง</td>
        <td class="val">${rfEst.antennaHeightM} ม. / ${rfEst.antennaPattern} (${rfEst.azimuthDeg}°)</td>
      </tr>
      <tr>
        <td>กำลังส่งประสิทธิผล (ERP)</td>
        <td class="val">${rfEst.erpWatts} W (${rfEst.erpDbm} dBm)</td>
        <td>กำลังส่ง EIRP</td>
        <td class="val">${rfEst.eirpWatts} W (${rfEst.eirpDbm} dBm)</td>
      </tr>
      <tr>
        <td>เส้นขอบฟ้าวิทยุ (Radio Horizon)</td>
        <td class="val">${rfEst.radioHorizonKm} กม.</td>
        <td>ระยะคาดการณ์ (Handheld / Mobile)</td>
        <td class="val">${rfEst.tiers[2]?.maxRadiusKm ?? 0} กม. / ${rfEst.tiers[1]?.maxRadiusKm ?? 0} กม.</td>
      </tr>
      <tr>
        <td colspan="4" class="muted" style="padding: 6px 10px;">
          หมายเหตุ: แผนภูมินี้เป็นการประเมินเบื้องต้นจากพารามิเตอร์ที่กรอกในแบบ AR-01 ยังไม่รวมการบดบังของอาคารและภูมิประเทศเฉพาะจุด (สามารถตรวจสอบร่วมกับโหมดภูมิประเทศ SRTM ในระบบได้)
        </td>
      </tr>
    </table>
  </section>

</body>
</html>`;
}
