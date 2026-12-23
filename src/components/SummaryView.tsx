"use client";

import { useMemo } from "react";
import { AlertTriangle, MapPin, Radio, Signal } from "lucide-react";
import { getNetworkColor } from "@/domain/colors";
import type { GatewayStation } from "@/domain/types";

interface SummaryViewProps {
  stations: GatewayStation[];
  networkColors?: Record<string, string>;
  onFilterByNetwork: (network: string) => void;
  onFilterByProvince: (province: string) => void;
}

export function SummaryView({
  stations,
  networkColors,
  onFilterByNetwork,
  onFilterByProvince,
}: SummaryViewProps) {
  const stats = useMemo(() => {
    const byNetwork = new Map<string, number>();
    const byProvince = new Map<string, number>();
    const byRegion = new Map<string, number>();
    const byStatus = new Map<string, number>();

    let mappedCount = 0;
    let issueCount = 0;

    for (const s of stations) {
      byNetwork.set(s.linkedNetwork, (byNetwork.get(s.linkedNetwork) ?? 0) + 1);
      byProvince.set(s.province, (byProvince.get(s.province) ?? 0) + 1);
      byRegion.set(s.region, (byRegion.get(s.region) ?? 0) + 1);
      byStatus.set(s.status, (byStatus.get(s.status) ?? 0) + 1);
      if (s.latitude !== null && s.longitude !== null) mappedCount++;
      if (s.qualityIssues.length > 0) issueCount++;
    }

    const sortEntries = (m: Map<string, number>) =>
      Array.from(m.entries()).sort((a, b) => b[1] - a[1]);

    return {
      total: stations.length,
      mappedCount,
      issueCount,
      provinceCount: byProvince.size,
      networks: sortEntries(byNetwork),
      provinces: sortEntries(byProvince).slice(0, 12),
      regions: sortEntries(byRegion),
      statuses: sortEntries(byStatus),
    };
  }, [stations]);

  const maxNetwork = stats.networks[0]?.[1] ?? 1;
  const maxProvince = stats.provinces[0]?.[1] ?? 1;

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>สถานีทั้งหมด (ตามตัวกรอง)</span>
              <Radio className="w-4 h-4 text-blue-500" />
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white">
              {stats.total}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>แสดงหมุดบนแผนที่ได้</span>
              <MapPin className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white">
              {stats.mappedCount}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>ครอบคลุม (จังหวัด)</span>
              <Signal className="w-4 h-4 text-violet-500" />
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white">
              {stats.provinceCount}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>จุดสังเกตพิกัดข้อมูล</span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-2 font-mono text-3xl font-bold text-amber-600 dark:text-amber-400">
              {stats.issueCount}
            </div>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* By Linked Network */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              สัดส่วนตาม Linked Network
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              คลิกที่โครงข่ายเพื่อกรองและดูบนแผนที่
            </p>
            <div className="space-y-3">
              {stats.networks.map(([network, count]) => {
                const color = getNetworkColor(network, networkColors);
                const pct = Math.round((count / maxNetwork) * 100);
                return (
                  <button
                    key={network}
                    type="button"
                    onClick={() => onFilterByNetwork(network)}
                    className="w-full text-left group"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                        {network}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {count} สถานี
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: color.hex,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Top Provinces */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              จังหวัดที่มีสถานีมากที่สุด (Top 12)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              คลิกที่จังหวัดเพื่อกรองและดูบนแผนที่
            </p>
            <div className="space-y-3">
              {stats.provinces.map(([province, count]) => {
                const pct = Math.round((count / maxProvince) * 100);
                return (
                  <button
                    key={province}
                    type="button"
                    onClick={() => onFilterByProvince(province)}
                    className="w-full text-left group"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                        {province}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {count} สถานี
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Status & Region breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              แยกตามภูมิภาค
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {stats.regions.map(([region, count]) => (
                <div
                  key={region}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs"
                >
                  <span className="text-slate-700 dark:text-slate-200">
                    {region}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              แยกตาม Operational Status
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {stats.statuses.map(([status, count]) => (
                <div
                  key={status}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs"
                >
                  <span className="text-slate-700 dark:text-slate-200">
                    {status}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
