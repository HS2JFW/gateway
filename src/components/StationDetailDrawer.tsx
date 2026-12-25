"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  FileCheck2,
  MapPin,
  Radio,
  Share2,
  ShieldCheck,
  User,
  X,
  Calendar,
  Compass,
  Radar,
} from "lucide-react";
import { ApprovalProgressBar } from "@/components/workflow/ApprovalProgressBar";
import { APPLICATION_STATUS_LABELS } from "@/domain/ar01-types";
import { getNetworkColor, getStatusBadgeClass } from "@/domain/colors";
import { evaluateLicenseExpiry } from "@/domain/license-expiry";
import type { GatewayStation } from "@/domain/types";

interface StationDetailDrawerProps {
  station: GatewayStation | null;
  distanceKm: number | null;
  showCoverage: boolean;
  coverageOpacity: number;
  showPropagationZones?: boolean;
  onTogglePropagationZones?: (show: boolean) => void;
  networkColors?: Record<string, string>;
  reportIssueUrl?: string;
  onToggleCoverage: (show: boolean) => void;
  onChangeCoverageOpacity: (opacity: number) => void;
  onClose: () => void;
}

export function StationDetailDrawer({
  station,
  distanceKm,
  showCoverage,
  coverageOpacity,
  showPropagationZones = false,
  onTogglePropagationZones,
  networkColors,
  reportIssueUrl,
  onToggleCoverage,
  onChangeCoverageOpacity,
  onClose,
}: StationDetailDrawerProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!station) return null;

  const networkColor = getNetworkColor(station.linkedNetwork, networkColors);
  const statusBadge = getStatusBadgeClass(station.status);
  const licenseExpiry = evaluateLicenseExpiry(
    station.licenseExpireDateIso ||
      station.licenseExpireDateRaw ||
      station.application?.licenseExpireDate,
  );
  const showExpiryAlert =
    licenseExpiry.state === "expired" ||
    licenseExpiry.state === "expiring_7" ||
    licenseExpiry.state === "expiring_30" ||
    licenseExpiry.state === "expiring_90";

  const copyToClipboard = async (value: string, fieldName: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  const handleShare = () => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("station", station.id);
    copyToClipboard(url.toString(), "share");
  };

  const googleMapsUrl =
    !station.locationMasked &&
    station.latitude !== null &&
    station.longitude !== null
      ? `https://www.google.com/maps/search/?api=1&query=${station.latitude},${station.longitude}`
      : null;

  return (
    <aside
      aria-label={`รายละเอียดสถานี ${station.callsign}`}
      className="fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] md:inset-y-0 md:left-auto md:right-0 md:top-0 md:max-h-none md:w-[400px] bg-white dark:bg-slate-900 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col rounded-t-3xl md:rounded-none"
    >
      {/* Mobile drag handle */}
      <div className="md:hidden flex justify-center pt-2 pb-1">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
      </div>

      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {station.callsign}
            </h2>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full border ${statusBadge}`}
            >
              {station.status}
            </span>
            {showExpiryAlert && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                  licenseExpiry.state === "expired"
                    ? "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800"
                    : "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800"
                }`}
              >
                {licenseExpiry.label}
              </span>
            )}
          </div>
          {station.callsign === "E25??" &&
            station.keeper &&
            station.keeper !== "-" && (
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-600 dark:text-slate-300">
                ผู้ควบคุมสถานี: {station.keeper}
              </div>
            )}
          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full border ${networkColor.badgeClass}`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: networkColor.hex }}
              />
              {station.linkedNetwork}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {station.signalMode}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 text-xs font-mono font-medium rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {station.band}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          aria-label="ปิดแผงรายละเอียด"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {/* Data quality warnings if any */}
        {station.qualityIssues.length > 0 && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 p-3 space-y-1">
            {station.qualityIssues.map((issue) => (
              <div
                key={issue.code}
                className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{issue.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* RF Coverage Overlay Controls (Radio Mobile) */}
        {station.coverageOverlay && (
          <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900 dark:text-blue-200">
                <Radar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>RF Coverage Map</span>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-blue-800 dark:text-blue-200">
                <input
                  type="checkbox"
                  checked={showCoverage}
                  onChange={(e) => onToggleCoverage(e.target.checked)}
                  className="rounded border-blue-300 text-blue-600 focus:ring-blue-500"
                />
                <span>แสดงบนแผนที่</span>
              </label>
            </div>

            {station.coverageOverlay.description && (
              <div className="font-mono text-[11px] text-blue-800/90 dark:text-blue-300/90">
                {station.coverageOverlay.description}
              </div>
            )}

            {showCoverage && (
              <div className="flex items-center gap-2.5 pt-1">
                <span className="text-[11px] text-blue-700 dark:text-blue-300 shrink-0">
                  ความโปร่งใส
                </span>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={coverageOpacity}
                  onChange={(e) =>
                    onChangeCoverageOpacity(Number(e.target.value))
                  }
                  className="flex-1 accent-blue-600 h-1.5 cursor-pointer"
                />
                <span className="font-mono text-[11px] text-blue-800 dark:text-blue-200 w-9 text-right">
                  {Math.round(coverageOpacity * 100)}%
                </span>
              </div>
            )}
          </div>
        )}

        {/* AR-01 Application Progress & NBTC License Info */}
        {station.application && (
          <div
            className={`rounded-xl border p-3.5 space-y-3 ${
              station.application.isPendingLicense
                ? "bg-orange-50/70 dark:bg-orange-950/30 border-orange-200 dark:border-orange-900"
                : "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900"
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                {station.application.isPendingLicense ? (
                  <FileCheck2 className="w-4 h-4 text-orange-600" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                )}
                <span>
                  {station.application.isPendingLicense
                    ? "ขั้นตอนการขออนุญาต (แบบ AR-01)"
                    : "ข้อมูลการอนุญาตจาก กสทช. (AR-01)"}
                </span>
              </div>
              <Link
                href={`/verify/${encodeURIComponent(station.application.referenceCode)}`}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>ตรวจสอบเอกสาร</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <ApprovalProgressBar status={station.application.status} compact />

            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">เลขที่คำขอ:</span>
                <span className="font-mono font-semibold">
                  {station.application.referenceCode}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">สถานะปัจจุบัน:</span>
                <span className="font-semibold">
                  {APPLICATION_STATUS_LABELS[station.application.status]}
                </span>
              </div>
              {station.application.associationName && (
                <div className="flex items-start justify-between gap-2">
                  <span className="text-slate-500 shrink-0">สมาคมฯ รับรอง:</span>
                  <span className="text-right font-medium">
                    {station.application.associationName}
                    {station.application.associationSignedDate
                      ? ` (${station.application.associationSignedDate})`
                      : ""}
                  </span>
                </div>
              )}
            </div>

            {station.application.status === "license_issued" && (
              <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-800/80 space-y-1 text-xs">
                <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                  รายละเอียดหนังสืออนุญาต กสทช.
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">เลขที่ใบอนุญาต:</span>
                  <span className="font-mono font-bold">
                    {station.application.licenseNumber || "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">ความถี่ที่ได้รับอนุญาต:</span>
                  <span className="font-mono font-semibold">
                    {station.application.assignedFrequency || "-"}
                  </span>
                </div>
                {station.application.ctcssTone && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">CTCSS Tone:</span>
                    <span className="font-mono font-semibold">
                      {station.application.ctcssTone}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">วันที่ออกใบอนุญาต:</span>
                  <span className="font-medium">
                    {station.application.licensedDate || "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">วันหมดอายุ:</span>
                  <span className="font-medium">
                    {station.application.licenseExpireDate || "-"}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Propagation Estimate Footprint Toggle (replace blurred radius circle with RF propagation contours) */}
        {station.propagationTiers &&
          station.propagationTiers.length > 0 &&
          onTogglePropagationZones && (
            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200 inline-flex items-center gap-1.5">
                  <Radar className="w-4 h-4 text-indigo-600" />
                  <span>การแพร่กระจายคลื่น (Propagation)</span>
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-800 dark:text-indigo-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPropagationZones}
                    onChange={(e) => onTogglePropagationZones(e.target.checked)}
                    className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>แสดงแทนวงกลมรัศมี</span>
                </label>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-indigo-900/80 dark:text-indigo-300">
                {station.propagationTiers
                  .slice()
                  .reverse()
                  .map((t) => (
                    <span key={t.id} className="inline-flex items-center gap-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: t.color }}
                      />
                      <span>
                        {t.label}: ~{t.maxRadiusKm} กม.
                      </span>
                    </span>
                  ))}
              </div>
            </div>
          )}

        {/* Primary Radio Parameters */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Radio className="w-3.5 h-3.5" />
                Channel &amp; Frequency
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 dark:text-white">
                {station.frequencyDisplay}
              </div>
              {station.channelCode && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  ช่องสัญญาณ: <span className="font-mono font-medium">{station.channelCode}</span>
                </div>
              )}
            </div>
            {station.frequencyMhz !== null && (
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(station.frequencyMhz!.toFixed(4), "freq")
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
              >
                {copiedField === "freq" ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy ความถี่</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                CTCSS Tone
              </div>
              <div className="mt-0.5 font-mono text-base font-medium text-slate-900 dark:text-white">
                {station.ctcssRaw}
              </div>
            </div>
            {station.ctcssCopyValue && (
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(station.ctcssCopyValue!, "ctcss")
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
              >
                {copiedField === "ctcss" ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy โทน</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Location & Keeper Info */}
        <div className="space-y-2.5 text-sm">
          <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <User className="w-4 h-4" /> Keeper (ผู้ควบคุมสถานี)
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {station.keeper}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <MapPin className="w-4 h-4" /> จังหวัด / ภูมิภาค
            </span>
            <span className="text-right font-medium text-slate-900 dark:text-white">
              {station.province}
              <span className="block text-xs text-slate-500 dark:text-slate-400 font-normal">
                {station.region}
              </span>
            </span>
          </div>

          {distanceKm !== null && (
            <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Compass className="w-4 h-4" /> ระยะทางจากคุณ
              </span>
              <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                {distanceKm.toFixed(1)} กม.
              </span>
            </div>
          )}

          <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">
              Grid Locator
            </span>
            <span className="font-mono font-medium text-slate-900 dark:text-white">
              {station.locator}
            </span>
          </div>

          {!station.locationMasked ? (
            <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">
                พิกัด (Lat, Long)
              </span>
              <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                {station.latitude !== null && station.longitude !== null
                  ? `${station.latitude.toFixed(5)}, ${station.longitude.toFixed(5)}`
                  : "ไม่มีพิกัด"}
              </span>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">
                พื้นที่แสดงผล (PDPA)
              </span>
              <span className="text-right text-xs text-slate-600 dark:text-slate-300">
                ปกปิดพิกัดจริง · วงกลมโดยประมาณ ~{station.privacyRadiusKm ?? 4.5} กม.
              </span>
            </div>
          )}

          <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 shrink-0">
              Coverage Area
            </span>
            <span className="text-right text-slate-800 dark:text-slate-200">
              {station.coverageArea}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Calendar className="w-4 h-4" /> วันที่อนุญาต
            </span>
            <span className="text-slate-800 dark:text-slate-200">
              {station.licensedDateRaw}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 py-1.5">
            <span className="text-slate-500 dark:text-slate-400">
              วันหมดอายุใบอนุญาต
            </span>
            <span className="text-slate-800 dark:text-slate-200">
              {station.licenseExpireDateRaw}
            </span>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:pb-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex items-center gap-2">
        {googleMapsUrl && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition"
          >
            <ExternalLink className="w-4 h-4" />
            <span>นำทาง Google Maps</span>
          </a>
        )}
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
        >
          {copiedField === "share" ? (
            <>
              <Check className="w-4 h-4 text-emerald-600" />
              <span>คัดลอกลิงก์แล้ว</span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4" />
              <span>แชร์</span>
            </>
          )}
        </button>
        {reportIssueUrl && (
          <a
            href={reportIssueUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title="แจ้งแก้ไขข้อมูลสถานี"
          >
            แจ้งแก้ไข
          </a>
        )}
      </div>
    </aside>
  );
}
