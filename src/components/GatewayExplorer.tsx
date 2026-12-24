"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  FileText,
  Info,
  LocateFixed,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Radio,
  RotateCcw,
  Search,
  Shield,
  SlidersHorizontal,
  Sun,
  Table2,
  User,
  X,
} from "lucide-react";
import type { PublicSiteConfig } from "@/data/config-store";
import { getNetworkColor } from "@/domain/colors";
import { haversineKm } from "@/domain/maidenhead";
import type {
  GatewayDataset,
  GatewayFilters,
  GatewayStation,
} from "@/domain/types";
import { LogoutButton } from "./auth/LogoutButton";
import { GatewayMapCanvas } from "./GatewayMapCanvas";
import { StationDetailDrawer } from "./StationDetailDrawer";
import { StationTableView } from "./StationTableView";
import { SummaryView } from "./SummaryView";

type ViewMode = "map" | "table" | "summary";

interface GatewayExplorerProps {
  initialDataset: GatewayDataset;
  siteConfig: PublicSiteConfig;
  currentUser?: { name: string; role: string } | null;
}

export function GatewayExplorer({
  initialDataset,
  siteConfig,
  currentUser,
}: GatewayExplorerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("map");
  const [isDark, setIsDark] = useState(false);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [showCoverage, setShowCoverage] = useState(true);
  const [coverageOpacity, setCoverageOpacity] = useState(0.7);
  const [showFilterPopover, setShowFilterPopover] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [filters, setFilters] = useState<GatewayFilters>({
    search: "",
    province: "",
    region: "",
    linkedNetwork: "",
    band: "",
    status: "",
    onlyIssues: false,
  });

  // Hydrate theme + URL query state on mount
  useEffect(() => {
    const savedTheme = window.localStorage.getItem("gatewaymap-theme");
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;
    const dark = savedTheme ? savedTheme === "dark" : prefersDark;
    setIsDark(dark);
    document.documentElement.classList.toggle("dark", dark);

    const params = new URLSearchParams(window.location.search);
    const stationParam = params.get("station");
    const viewParam = params.get("view");
    if (viewParam === "map" || viewParam === "table" || viewParam === "summary") {
      setViewMode(viewParam);
    }
    if (stationParam) {
      setSelectedStationId(stationParam);
    }
    setFilters({
      search: params.get("q") ?? "",
      province: params.get("province") ?? "",
      region: params.get("region") ?? "",
      linkedNetwork: params.get("network") ?? "",
      band: params.get("band") ?? "",
      status: params.get("status") ?? "",
      onlyIssues: params.get("issues") === "1",
    });
  }, []);

  // Sync state to Shareable URL
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const setOrDelete = (key: string, value: string | null) => {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    };

    setOrDelete("station", selectedStationId);
    setOrDelete("view", viewMode === "map" ? null : viewMode);
    setOrDelete("q", filters.search || null);
    setOrDelete("province", filters.province || null);
    setOrDelete("region", filters.region || null);
    setOrDelete("network", filters.linkedNetwork || null);
    setOrDelete("band", filters.band || null);
    setOrDelete("status", filters.status || null);
    setOrDelete("issues", filters.onlyIssues ? "1" : null);

    window.history.replaceState({}, "", url.toString());
  }, [filters, selectedStationId, viewMode]);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      window.localStorage.setItem("gatewaymap-theme", next ? "dark" : "light");
      return next;
    });
  };

  const stations = initialDataset.stations;

  const filterOptions = useMemo(() => {
    const regions = new Set<string>();
    const provinces = new Set<string>();
    const networkCounts = new Map<string, number>();
    const bands = new Set<string>();
    const statuses = new Set<string>();

    for (const s of stations) {
      regions.add(s.region);
      if (!filters.region || s.region === filters.region) {
        provinces.add(s.province);
      }
      networkCounts.set(
        s.linkedNetwork,
        (networkCounts.get(s.linkedNetwork) ?? 0) + 1,
      );
      bands.add(s.band);
      statuses.add(s.status);
    }

    const linkedNetworks = Array.from(networkCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);

    return {
      regions: Array.from(regions).sort((a, b) => a.localeCompare(b, "th")),
      provinces: Array.from(provinces).sort((a, b) => a.localeCompare(b, "th")),
      linkedNetworks,
      bands: Array.from(bands).sort(),
      statuses: Array.from(statuses).sort(),
    };
  }, [stations, filters.region]);

  const issueCount = useMemo(
    () => stations.filter((s) => s.qualityIssues.length > 0).length,
    [stations],
  );

  const activeAdvancedFilterCount = [
    filters.region,
    filters.province,
    filters.band,
    filters.status,
    filters.onlyIssues ? "1" : "",
  ].filter(Boolean).length;

  const hasAnyFilter = Boolean(
    filters.search || filters.linkedNetwork || activeAdvancedFilterCount > 0,
  );

  const distancesById = useMemo(() => {
    const map = new Map<string, number>();
    if (!userLocation) return map;
    for (const s of stations) {
      if (s.latitude !== null && s.longitude !== null) {
        map.set(
          s.id,
          haversineKm(userLocation, { lat: s.latitude, lng: s.longitude }),
        );
      }
    }
    return map;
  }, [stations, userLocation]);

  const filteredStations = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = stations.filter((s) => {
      if (filters.region && s.region !== filters.region) return false;
      if (filters.province && s.province !== filters.province) return false;
      if (filters.linkedNetwork && s.linkedNetwork !== filters.linkedNetwork)
        return false;
      if (filters.band && s.band !== filters.band) return false;
      if (filters.status && s.status !== filters.status) return false;
      if (filters.onlyIssues && s.qualityIssues.length === 0) return false;

      if (q) {
        const haystack = [
          s.callsign,
          s.keeper,
          s.province,
          s.region,
          s.channelRaw,
          s.frequencyDisplay,
          s.linkedNetwork,
          s.signalMode,
          s.locator,
          s.coverageArea,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (userLocation) {
      list.sort(
        (a, b) =>
          (distancesById.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
          (distancesById.get(b.id) ?? Number.MAX_SAFE_INTEGER),
      );
    }

    return list;
  }, [stations, filters, userLocation, distancesById]);

  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId) ?? null,
    [stations, selectedStationId],
  );

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGeoError("เบราว์เซอร์ของคุณไม่รองรับการระบุตำแหน่ง GPS");
      return;
    }
    setIsLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setIsLocating(false);
      },
      () => {
        setGeoError("ไม่สามารถเข้าถึงพิกัด GPS ได้ กรุณาอนุญาตสิทธิ์ตำแหน่ง");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const resetFilters = () => {
    setFilters({
      search: "",
      province: "",
      region: "",
      linkedNetwork: "",
      band: "",
      status: "",
      onlyIssues: false,
    });
  };

  const handleSelectStation = (station: GatewayStation, openMap?: boolean) => {
    setSelectedStationId(station.id);
    if (openMap) setViewMode("map");
  };

  const accountHref = currentUser
    ? currentUser.role === "applicant"
      ? "/my-applications"
      : "/admin"
    : "/login";

  const selectClass =
    "w-full h-11 sm:h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-base sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="h-[100dvh] w-full max-w-full flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Desktop Top Bar ONLY (hidden on mobile < md so map is 100% full-bleed) */}
      <header className="hidden md:flex h-14 shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-5 items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Radio className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {siteConfig.site.title}
            </h1>
            {siteConfig.site.subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden md:block">
                {siteConfig.site.subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Desktop View Mode Switcher */}
        <nav
          aria-label="มุมมองข้อมูล"
          className="hidden md:flex items-center rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1"
        >
          {(
            [
              ["map", "แผนที่", MapIcon],
              ["table", "ตารางรายชื่อ", Table2],
              ["summary", "สรุปภาพรวม", BarChart3],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === mode
                  ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <Link
            href="/apply"
            className="hidden sm:inline-flex h-9 items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>ยื่นแบบ AR-01</span>
          </Link>

          {currentUser ? (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link
                href={accountHref}
                className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition max-w-[150px]"
              >
                <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="truncate">{currentUser.name}</span>
              </Link>
              <LogoutButton className="h-9 rounded-xl" />
            </div>
          ) : (
            <Link
              href="/login"
              className="hidden sm:inline-flex h-9 items-center gap-1.5 px-3 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <User className="w-3.5 h-3.5" />
              <span>เข้าสู่ระบบ</span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            aria-label={isDark ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด"}
            title={isDark ? "โหมดสว่าง" : "โหมดมืด (Night / Shack)"}
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Optional Warning Banner */}
      {(initialDataset.warning || geoError) && (
        <div className="shrink-0 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 z-20">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {geoError ?? initialDataset.warning}
          </span>
        </div>
      )}

      {/* Main Content Area (Full-bleed Map on Map Mode) */}
      <main className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* Floating Search & Quick Filter Chips Bar (overlays Map; docked cleanly on Table/Summary) */}
        <div
          className={
            viewMode === "map"
              ? "absolute top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3 sm:right-14 z-20 pointer-events-none flex flex-col gap-2 max-w-3xl"
              : "shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2.5 flex flex-col gap-2 z-20"
          }
        >
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 min-w-0">
            {/* Mobile 3-line Hamburger Menu Button (replaces Top & Bottom bars on < md) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-md text-slate-700 dark:text-slate-200 shrink-0"
              aria-label="เปิดเมนู"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Glassmorphic Search Input (full-width on mobile, 16px text prevents iOS zoom) */}
            <div className="relative flex-1 min-w-0 sm:max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) =>
                  setFilters({ ...filters, search: e.target.value })
                }
                placeholder="ค้นหา Callsign, จังหวัด, ความถี่..."
                className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-md text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, search: "" })}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  aria-label="ล้างคำค้นหา"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Desktop Near Me & Filter Trigger */}
            <button
              type="button"
              onClick={
                userLocation ? () => setUserLocation(null) : handleLocateMe
              }
              disabled={isLocating}
              className={`hidden sm:inline-flex h-10 items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold border shadow-md backdrop-blur-md transition shrink-0 ${
                userLocation
                  ? "bg-sky-600 border-sky-600 text-white"
                  : "bg-white/95 dark:bg-slate-900/95 border-slate-200/90 dark:border-slate-700/90 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <LocateFixed
                className={`w-4 h-4 ${isLocating ? "animate-spin" : ""}`}
              />
              <span>
                {isLocating
                  ? "กำลังหา..."
                  : userLocation
                    ? "ใกล้ฉัน ✓"
                    : "ใกล้ฉัน"}
              </span>
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowFilterPopover((v) => !v)}
                className={`h-10 inline-flex items-center gap-1.5 px-3 sm:px-3.5 rounded-xl text-xs font-semibold border shadow-md backdrop-blur-md transition ${
                  activeAdvancedFilterCount > 0 || showFilterPopover
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "bg-white/95 dark:bg-slate-900/95 border-slate-200/90 dark:border-slate-700/90 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
                aria-label="ตัวกรองละเอียด"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">ตัวกรอง</span>
                {activeAdvancedFilterCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-[10px] font-bold">
                    {activeAdvancedFilterCount}
                  </span>
                )}
              </button>

              {/* Desktop Popover / Mobile Bottom Sheet */}
              {showFilterPopover && (
                <>
                  <div
                    className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] z-40 sm:hidden"
                    onClick={() => setShowFilterPopover(false)}
                  />
                  <div className="fixed inset-x-0 bottom-0 sm:absolute sm:inset-auto sm:right-0 sm:left-0 sm:mt-2 w-full sm:w-80 rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-700 shadow-2xl p-5 sm:p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-4 space-y-3 z-50">
                    <div className="sm:hidden flex justify-center -mt-2 mb-1">
                      <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm sm:text-xs font-bold text-slate-900 dark:text-white">
                        ตัวกรองละเอียด ({filteredStations.length}/{stations.length} สถานี)
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowFilterPopover(false)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      <select
                        aria-label="ภูมิภาค"
                        value={filters.region}
                        onChange={(e) =>
                          setFilters({
                            ...filters,
                            region: e.target.value,
                            province: "",
                          })
                        }
                        className={selectClass}
                      >
                        <option value="">ทุกภูมิภาค</option>
                        {filterOptions.regions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="จังหวัด"
                        value={filters.province}
                        onChange={(e) =>
                          setFilters({ ...filters, province: e.target.value })
                        }
                        className={selectClass}
                      >
                        <option value="">ทุกจังหวัด</option>
                        {filterOptions.provinces.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          aria-label="ย่านความถี่"
                          value={filters.band}
                          onChange={(e) =>
                            setFilters({ ...filters, band: e.target.value })
                          }
                          className={selectClass}
                        >
                          <option value="">ทุกย่าน</option>
                          {filterOptions.bands.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="สถานะ"
                          value={filters.status}
                          onChange={(e) =>
                            setFilters({ ...filters, status: e.target.value })
                          }
                          className={selectClass}
                        >
                          <option value="">ทุกสถานะ</option>
                          {filterOptions.statuses.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>

                      {issueCount > 0 && (
                        <label className="flex items-center gap-2 text-xs pt-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={filters.onlyIssues}
                            onChange={(e) =>
                              setFilters({
                                ...filters,
                                onlyIssues: e.target.checked,
                              })
                            }
                          />
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                          <span>เฉพาะแถวที่มีจุดสังเกตพิกัด ({issueCount})</span>
                        </label>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {hasAnyFilter && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="flex-1 h-10 sm:h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>ล้างตัวกรอง</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowFilterPopover(false)}
                        className="sm:hidden flex-1 h-10 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                      >
                        ดูผลลัพธ์ ({filteredStations.length})
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Quick Horizontal Scrollable Chips (includes Near Me on mobile!) */}
          <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={
                userLocation ? () => setUserLocation(null) : handleLocateMe
              }
              disabled={isLocating}
              className={`sm:hidden h-8 inline-flex items-center gap-1 px-3 rounded-full text-xs font-semibold shrink-0 shadow-xs border transition ${
                userLocation
                  ? "bg-sky-600 text-white border-sky-600"
                  : "bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
              }`}
            >
              <LocateFixed
                className={`w-3.5 h-3.5 ${isLocating ? "animate-spin" : ""}`}
              />
              <span>{userLocation ? "ใกล้ฉัน ✓" : "ใกล้ฉัน"}</span>
            </button>

            <button
              type="button"
              onClick={() => setFilters({ ...filters, linkedNetwork: "" })}
              className={`h-8 sm:h-7 px-3 rounded-full text-xs font-semibold shrink-0 shadow-xs border transition ${
                !filters.linkedNetwork
                  ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                  : "bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white"
              }`}
            >
              ทั้งหมด ({filteredStations.length})
            </button>
            {filterOptions.linkedNetworks.slice(0, 7).map((net) => {
              const active = filters.linkedNetwork === net;
              const color = getNetworkColor(net, siteConfig.map.networkColors);
              return (
                <button
                  key={net}
                  type="button"
                  onClick={() =>
                    setFilters({
                      ...filters,
                      linkedNetwork: active ? "" : net,
                    })
                  }
                  className={`h-8 sm:h-7 inline-flex items-center gap-1.5 px-3 rounded-full text-xs font-medium shrink-0 shadow-xs border transition ${
                    active
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white"
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: active ? "#fff" : color.hex }}
                  />
                  <span>{net}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* View Modes */}
        {viewMode === "map" && (
          <>
            <GatewayMapCanvas
              stations={filteredStations}
              selectedStation={selectedStation}
              onSelectStation={(s) => setSelectedStationId(s.id)}
              userLocation={userLocation}
              isDarkTheme={isDark}
              showCoverage={showCoverage}
              coverageOpacity={coverageOpacity}
              defaultBasemap={siteConfig.map.defaultBasemap}
              defaultCenter={[
                siteConfig.map.defaultCenterLng,
                siteConfig.map.defaultCenterLat,
              ]}
              defaultZoom={siteConfig.map.defaultZoom}
              networkColors={siteConfig.map.networkColors}
            />

            {/* Nearest stations quick strip when Near Me is active */}
            {userLocation && filteredStations.length > 0 && !selectedStation && (
              <div className="absolute bottom-20 md:bottom-6 right-3 left-3 sm:left-auto sm:w-80 z-10 rounded-2xl shadow-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-3.5">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-2">
                  สถานีที่ใกล้คุณที่สุด
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {filteredStations.slice(0, 5).map((s) => {
                    const dist = distancesById.get(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedStationId(s.id)}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {s.callsign}{" "}
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              · {s.linkedNetwork}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {s.frequencyDisplay} ({s.province})
                          </div>
                        </div>
                        {dist !== undefined && (
                          <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400 shrink-0 ml-2">
                            {dist.toFixed(1)} กม.
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {viewMode === "table" && (
          <div className="flex-1 min-h-0 overflow-hidden">
            <StationTableView
              stations={filteredStations}
              distancesById={distancesById}
              selectedStationId={selectedStationId}
              networkColors={siteConfig.map.networkColors}
              onSelectStation={handleSelectStation}
            />
          </div>
        )}

        {viewMode === "summary" && (
          <div className="flex-1 min-h-0 overflow-hidden">
            <SummaryView
              stations={filteredStations}
              networkColors={siteConfig.map.networkColors}
              onFilterByNetwork={(network) => {
                setFilters((f) => ({ ...f, linkedNetwork: network }));
                setViewMode("map");
              }}
              onFilterByProvince={(province) => {
                setFilters((f) => ({ ...f, province }));
                setViewMode("map");
              }}
            />
          </div>
        )}

        {/* Detail Drawer */}
        <StationDetailDrawer
          station={selectedStation}
          distanceKm={
            selectedStation
              ? (distancesById.get(selectedStation.id) ?? null)
              : null
          }
          showCoverage={showCoverage}
          coverageOpacity={coverageOpacity}
          networkColors={siteConfig.map.networkColors}
          reportIssueUrl={siteConfig.site.reportIssueUrl}
          onToggleCoverage={setShowCoverage}
          onChangeCoverageOpacity={setCoverageOpacity}
          onClose={() => setSelectedStationId(null)}
        />
      </main>

      {/* Mobile Slide-over Hamburger Menu Drawer (< md) */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col">
            <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Radio className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate text-slate-900 dark:text-white">
                    {siteConfig.site.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {stations.length} สถานีเชื่อมโยง
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="ปิดเมนู"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              <div className="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                มุมมองข้อมูล
              </div>
              {(
                [
                  ["map", "แผนที่สถานี", MapIcon],
                  ["table", "ตารางรายชื่อสถานี", Table2],
                  ["summary", "สรุปภาพรวม & สถิติ", BarChart3],
                ] as const
              ).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setViewMode(mode);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-left transition ${
                    viewMode === mode
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}

              <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                บริการคำขอตั้งสถานี
              </div>
              <Link
                href="/apply"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/60"
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>ยื่นแบบคำขอ AR-01</span>
              </Link>

              {currentUser && (
                <Link
                  href="/my-applications"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <User className="w-4 h-4 shrink-0" />
                  <span>คำขอ AR-01 ของฉัน</span>
                </Link>
              )}

              {currentUser && currentUser.role !== "applicant" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Shield className="w-4 h-4 shrink-0 text-blue-600" />
                  <span>หน้าเจ้าหน้าที่ / Admin</span>
                </Link>
              )}

              <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                การแสดงผล
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="flex items-center gap-3">
                  {isDark ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                  <span>{isDark ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด"}</span>
                </span>
              </button>
            </nav>

            <div className="p-3 border-t border-slate-200 dark:border-slate-800 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {currentUser ? (
                <div className="space-y-2">
                  <div className="px-3 text-xs text-slate-500 truncate">
                    ผู้ใช้:{" "}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {currentUser.name}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/auth/logout", { method: "POST" });
                      window.location.href = "/";
                    }}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  <User className="w-4 h-4" />
                  <span>เข้าสู่ระบบ</span>
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
