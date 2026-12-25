"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, BellRing, CalendarClock, RefreshCw } from "lucide-react";
import {
  formatThaiBuddhistDate,
  type StationApplicationRecord,
} from "@/domain/ar01-types";
import {
  evaluateLicenseExpiry,
  type LicenseExpiryState,
} from "@/domain/license-expiry";
import type { GatewayStation } from "@/domain/types";

interface AdminExpiringTabProps {
  applications: StationApplicationRecord[];
  stations: GatewayStation[];
  isSuperAdmin: boolean;
  onNotify: (type: "success" | "error", text: string) => void;
}

interface ExpiryRow {
  key: string;
  source: "AR-01" | "Google Sheet";
  callsign: string;
  province: string;
  licenseNumber: string;
  expireDisplay: string;
  daysRemaining: number;
  state: LicenseExpiryState;
  label: string;
}

export function AdminExpiringTab({
  applications,
  stations,
  isSuperAdmin,
  onNotify,
}: AdminExpiringTabProps) {
  const [filter, setFilter] = useState<"all" | "expired" | "30d" | "90d">("all");
  const [running, setRunning] = useState(false);

  const rows = useMemo(() => {
    const list: ExpiryRow[] = [];
    const seenCallsigns = new Set<string>();

    // 1. Issued AR-01 applications
    for (const app of applications) {
      if (app.status !== "license_issued" || !app.license?.licenseExpireDate) {
        continue;
      }
      const ev = evaluateLicenseExpiry(app.license.licenseExpireDate);
      if (ev.daysRemaining === null || ev.daysRemaining > 90) continue;
      const callsign = (
        app.license.stationCallsign || app.payload.applicantCallsign
      ).toUpperCase();
      seenCallsigns.add(callsign);
      list.push({
        key: `ar01-${app.referenceCode}`,
        source: "AR-01",
        callsign,
        province: app.payload.stationProvince,
        licenseNumber: app.license.licenseNumber || app.referenceCode,
        expireDisplay:
          formatThaiBuddhistDate(app.license.licenseExpireDate) ||
          app.license.licenseExpireDate,
        daysRemaining: ev.daysRemaining,
        state: ev.state,
        label: ev.label,
      });
    }

    // 2. Google Sheet stations (not already listed from AR-01)
    for (const s of stations) {
      const rawExpire = s.licenseExpireDateIso || s.licenseExpireDateRaw;
      const ev = evaluateLicenseExpiry(rawExpire);
      if (ev.daysRemaining === null || ev.daysRemaining > 90) continue;
      const cs = s.callsign.toUpperCase();
      if (cs !== "E25??" && seenCallsigns.has(cs)) continue;
      list.push({
        key: `sheet-${s.id}`,
        source: "Google Sheet",
        callsign: s.callsign,
        province: s.province,
        licenseNumber: s.keeper !== "-" ? `Keeper: ${s.keeper}` : "-",
        expireDisplay: s.licenseExpireDateRaw || ev.expireIso || "-",
        daysRemaining: ev.daysRemaining,
        state: ev.state,
        label: ev.label,
      });
    }

    return list.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [applications, stations]);

  const counts = useMemo(() => {
    let expired = 0;
    let d30 = 0;
    let d90 = 0;
    for (const r of rows) {
      if (r.daysRemaining < 0) expired++;
      else if (r.daysRemaining <= 30) d30++;
      else d90++;
    }
    return { expired, d30, d90 };
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (filter === "expired") return r.daysRemaining < 0;
      if (filter === "30d") return r.daysRemaining >= 0 && r.daysRemaining <= 30;
      if (filter === "90d") return r.daysRemaining > 30 && r.daysRemaining <= 90;
      return true;
    });
  }, [rows, filter]);

  const handleRunReminderNow = async () => {
    setRunning(true);
    try {
      const res = await fetch("/api/cron/check-expiring-licenses", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "ตรวจสอบแจ้งเตือนไม่สำเร็จ");
        return;
      }
      onNotify(
        "success",
        `ตรวจสอบใบอนุญาต AR-01 แล้ว ${data.checked} รายการ · ส่งแจ้งเตือนใหม่ ${data.triggered} รายการ`,
      );
    } catch {
      onNotify("error", "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(
          [
            ["expired", "หมดอายุแล้ว", counts.expired, "text-rose-600"],
            ["30d", "หมดอายุใน 30 วัน", counts.d30, "text-orange-600"],
            ["90d", "หมดอายุใน 31–90 วัน", counts.d90, "text-amber-600"],
            ["all", "รวมทั้งหมด (≤ 90 วัน)", rows.length, "text-slate-900 dark:text-white"],
          ] as const
        ).map(([fKey, label, cnt, color]) => (
          <button
            key={fKey}
            type="button"
            onClick={() => setFilter(fKey)}
            className={`rounded-2xl bg-white dark:bg-slate-900 border p-3.5 text-left transition ${
              filter === fKey
                ? "border-blue-500 ring-2 ring-blue-100 dark:ring-blue-950"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            <div className="text-[11px] font-medium text-slate-500">{label}</div>
            <div className={`mt-1 font-mono text-2xl font-bold ${color}`}>
              {cnt}
            </div>
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-blue-600" />
          <div>
            <h2 className="text-sm font-bold">
              ใบอนุญาตใกล้หมดอายุ / หมดอายุแล้ว ({filtered.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              แจ้งเตือนอัตโนมัติที่ 90, 30 และ 7 วันก่อนหมดอายุ (ไม่ส่งซ้ำ)
            </p>
          </div>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            disabled={running}
            onClick={handleRunReminderNow}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition"
          >
            {running ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <BellRing className="w-3.5 h-3.5" />
            )}
            <span>
              {running ? "กำลังตรวจสอบ..." : "ตรวจสอบและส่งแจ้งเตือนทันที"}
            </span>
          </button>
        )}
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            ไม่พบใบอนุญาตที่ใกล้หมดอายุในช่วงที่เลือก
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((row) => (
              <div
                key={row.key}
                className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-sm">
                      {row.callsign}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                      {row.source}
                    </span>
                    <span className="text-slate-500">จ.{row.province}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {row.licenseNumber} · หมดอายุ: <strong>{row.expireDisplay}</strong>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                    row.daysRemaining < 0
                      ? "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800"
                      : row.daysRemaining <= 30
                        ? "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800"
                        : "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800"
                  }`}
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>{row.label}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
