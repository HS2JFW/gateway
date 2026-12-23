"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ArrowUpDown, MapPin } from "lucide-react";
import { getNetworkColor, getStatusBadgeClass } from "@/domain/colors";
import type { GatewayStation } from "@/domain/types";

type SortKey =
  | "callsign"
  | "province"
  | "frequencyMhz"
  | "linkedNetwork"
  | "status"
  | "distance";

interface StationTableViewProps {
  stations: GatewayStation[];
  distancesById: Map<string, number>;
  selectedStationId: string | null;
  networkColors?: Record<string, string>;
  onSelectStation: (station: GatewayStation, openMap?: boolean) => void;
}

export function StationTableView({
  stations,
  distancesById,
  selectedStationId,
  networkColors,
  onSelectStation,
}: StationTableViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>(
    distancesById.size > 0 ? "distance" : "callsign",
  );
  const [sortAsc, setSortAsc] = useState(true);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const sorted = useMemo(() => {
    const copy = [...stations];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "callsign":
          cmp = a.callsign.localeCompare(b.callsign);
          break;
        case "province":
          cmp = a.province.localeCompare(b.province, "th");
          break;
        case "frequencyMhz":
          cmp = (a.frequencyMhz ?? 9999) - (b.frequencyMhz ?? 9999);
          break;
        case "linkedNetwork":
          cmp = a.linkedNetwork.localeCompare(b.linkedNetwork);
          break;
        case "status":
          cmp = a.status.localeCompare(b.status);
          break;
        case "distance": {
          const da = distancesById.get(a.id) ?? Number.MAX_SAFE_INTEGER;
          const db = distancesById.get(b.id) ?? Number.MAX_SAFE_INTEGER;
          cmp = da - db;
          break;
        }
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [stations, sortKey, sortAsc, distancesById]);

  const thBtn =
    "inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition";

  return (
    <div className="h-full overflow-auto p-3 sm:p-5">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("callsign")}
                    className={thBtn}
                  >
                    Callsign <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("province")}
                    className={thBtn}
                  >
                    จังหวัด <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("frequencyMhz")}
                    className={thBtn}
                  >
                    Channel / Frequency <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">CTCSS Tone</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("linkedNetwork")}
                    className={thBtn}
                  >
                    Linked Network <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">Keeper</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort("status")}
                    className={thBtn}
                  >
                    Status <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {distancesById.size > 0 && (
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleSort("distance")}
                      className={thBtn}
                    >
                      ระยะทาง <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                <th className="px-4 py-3">หมายเหตุข้อมูล</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={distancesById.size > 0 ? 9 : 8}
                    className="px-4 py-12 text-center text-slate-500 dark:text-slate-400"
                  >
                    ไม่พบสถานีเชื่อมโยงที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                sorted.map((s) => {
                  const netColor = getNetworkColor(s.linkedNetwork, networkColors);
                  const statusClass = getStatusBadgeClass(s.status);
                  const dist = distancesById.get(s.id);
                  const isSelected = s.id === selectedStationId;

                  return (
                    <tr
                      key={s.id}
                      onClick={() => onSelectStation(s, false)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? "bg-blue-50/70 dark:bg-blue-950/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{s.callsign}</span>
                          {s.latitude !== null && s.longitude !== null && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectStation(s, true);
                              }}
                              title="ดูบนแผนที่"
                              className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-slate-900 dark:text-slate-100">
                          {s.province}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {s.locator}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        <div className="text-slate-900 dark:text-slate-100">
                          {s.frequencyDisplay}
                        </div>
                        {s.channelCode && (
                          <div className="text-[11px] text-slate-400">
                            {s.channelCode} · {s.band}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {s.ctcssRaw}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-full border ${netColor.badgeClass}`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: netColor.hex }}
                          />
                          {s.linkedNetwork}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {s.keeper}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full border ${statusClass}`}
                        >
                          {s.status}
                        </span>
                      </td>
                      {distancesById.size > 0 && (
                        <td className="px-4 py-3 font-mono text-xs text-sky-600 dark:text-sky-400 whitespace-nowrap">
                          {dist !== undefined ? `${dist.toFixed(1)} กม.` : "-"}
                        </td>
                      )}
                      <td className="px-4 py-3 text-xs">
                        {s.qualityIssues.length === 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            ปกติ
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            {s.qualityIssues.map((issue) => (
                              <span
                                key={issue.code}
                                className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{issue.message}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
