"use client";

import { useState } from "react";
import {
  AlertTriangle,
  LocateFixed,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { GatewayFilters } from "@/domain/types";

interface FilterOptions {
  regions: string[];
  provinces: string[];
  linkedNetworks: string[];
  bands: string[];
  statuses: string[];
}

interface FilterBarProps {
  filters: GatewayFilters;
  options: FilterOptions;
  totalCount: number;
  filteredCount: number;
  issueCount: number;
  isLocating: boolean;
  hasUserLocation: boolean;
  onChange: (next: GatewayFilters) => void;
  onLocateMe: () => void;
  onClearLocation: () => void;
}

export function FilterBar({
  filters,
  options,
  totalCount,
  filteredCount,
  issueCount,
  isLocating,
  hasUserLocation,
  onChange,
  onLocateMe,
  onClearLocation,
}: FilterBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.region ||
      filters.province ||
      filters.linkedNetwork ||
      filters.band ||
      filters.status ||
      filters.onlyIssues,
  );

  const update = (patch: Partial<GatewayFilters>) => {
    onChange({ ...filters, ...patch });
  };

  const resetAll = () => {
    onChange({
      search: "",
      province: "",
      region: "",
      linkedNetwork: "",
      band: "",
      status: "",
      onlyIssues: false,
    });
  };

  const selectClass =
    "h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2.5">
      {/* Primary Row: Search + Near Me + Mobile Filter Toggle */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => update({ search: e.target.value })}
            placeholder="ค้นหา Callsign, จังหวัด, ความถี่, Keeper..."
            className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => update({ search: "" })}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="ล้างคำค้นหา"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Near Me GPS button */}
        <button
          type="button"
          onClick={hasUserLocation ? onClearLocation : onLocateMe}
          disabled={isLocating}
          className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium border transition ${
            hasUserLocation
              ? "bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          }`}
        >
          <LocateFixed
            className={`w-3.5 h-3.5 ${isLocating ? "animate-spin" : ""}`}
          />
          <span>
            {isLocating
              ? "กำลังหาพิกัด..."
              : hasUserLocation
                ? "ใกล้ฉัน (เปิดอยู่)"
                : "ใกล้ฉัน"}
          </span>
        </button>

        {/* Mobile filter expand button */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="lg:hidden h-9 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>ตัวกรอง</span>
        </button>

        {/* Desktop inline selects */}
        <div className="hidden lg:flex items-center gap-2 flex-wrap">
          <select
            aria-label="กรองตามภูมิภาค"
            value={filters.region}
            onChange={(e) => update({ region: e.target.value, province: "" })}
            className={selectClass}
          >
            <option value="">ทุกภูมิภาค</option>
            {options.regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามจังหวัด"
            value={filters.province}
            onChange={(e) => update({ province: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุกจังหวัด</option>
            {options.provinces.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตาม Linked Network"
            value={filters.linkedNetwork}
            onChange={(e) => update({ linkedNetwork: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุก Linked Network</option>
            {options.linkedNetworks.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามย่านความถี่"
            value={filters.band}
            onChange={(e) => update({ band: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุกย่าน (VHF/UHF)</option>
            {options.bands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามสถานะ"
            value={filters.status}
            onChange={(e) => update({ status: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุกสถานะ</option>
            {options.statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {issueCount > 0 && (
            <button
              type="button"
              onClick={() => update({ onlyIssues: !filters.onlyIssues })}
              className={`h-9 inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-medium border transition ${
                filters.onlyIssues
                  ? "bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
              title="แสดงเฉพาะแถวที่พิกัดว่างหรือห่างจาก Grid Locator เกิน 100 กม."
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span>พบจุดสังเกต ({issueCount})</span>
            </button>
          )}
        </div>

        {/* Result counter + Reset */}
        <div className="ml-auto flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            แสดง{" "}
            <strong className="font-mono text-slate-800 dark:text-slate-100">
              {filteredCount}
            </strong>{" "}
            / {totalCount} สถานี
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้างค่า</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Mobile Filters */}
      {mobileOpen && (
        <div className="lg:hidden mt-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-2">
          <select
            aria-label="กรองตามภูมิภาค"
            value={filters.region}
            onChange={(e) => update({ region: e.target.value, province: "" })}
            className={selectClass}
          >
            <option value="">ทุกภูมิภาค</option>
            {options.regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามจังหวัด"
            value={filters.province}
            onChange={(e) => update({ province: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุกจังหวัด</option>
            {options.provinces.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตาม Linked Network"
            value={filters.linkedNetwork}
            onChange={(e) => update({ linkedNetwork: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุก Linked Network</option>
            {options.linkedNetworks.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามย่านความถี่"
            value={filters.band}
            onChange={(e) => update({ band: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุกย่าน</option>
            {options.bands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามสถานะ"
            value={filters.status}
            onChange={(e) => update({ status: e.target.value })}
            className={selectClass}
          >
            <option value="">ทุกสถานะ</option>
            {options.statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {issueCount > 0 && (
            <button
              type="button"
              onClick={() => update({ onlyIssues: !filters.onlyIssues })}
              className={`h-9 inline-flex items-center justify-center gap-1 px-2 rounded-lg text-xs font-medium border ${
                filters.onlyIssues
                  ? "bg-amber-100 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span>จุดสังเกต ({issueCount})</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
