"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  FileText,
  Info,
  Map as MapIcon,
  Moon,
  Radio,
  Sun,
  Table2,
} from "lucide-react";
import type { PublicSiteConfig } from "@/data/config-store";
import { haversineKm } from "@/domain/maidenhead";
import type {
  GatewayDataset,
  GatewayFilters,
  GatewayStation,
} from "@/domain/types";
import { LogoutButton } from "./auth/LogoutButton";
import { FilterBar } from "./FilterBar";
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

  // Compute dropdown filter options
  const filterOptions = useMemo(() => {
    const regions = new Set<string>();
    const provinces = new Set<string>();
    const linkedNetworks = new Set<string>();
    const bands = new Set<string>();
    const statuses = new Set<string>();

    for (const s of stations) {
      regions.add(s.region);
      if (!filters.region || s.region === filters.region) {
        provinces.add(s.province);
      }
      linkedNetworks.add(s.linkedNetwork);
      bands.add(s.band);
      statuses.add(s.status);
    }

    return {
      regions: Array.from(regions).sort((a, b) => a.localeCompare(b, "th")),
      provinces: Array.from(provinces).sort((a, b) => a.localeCompare(b, "th")),
      linkedNetworks: Array.from(linkedNetworks).sort(),
      bands: Array.from(bands).sort(),
      statuses: Array.from(statuses).sort(),
    };
  }, [stations, filters.region]);

  const issueCount = useMemo(
    () => stations.filter((s) => s.qualityIssues.length > 0).length,
    [stations],
  );

  // Distances when Near Me is active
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

  // Apply search & filters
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

  const handleSelectStation = (station: GatewayStation, openMap?: boolean) => {
    setSelectedStationId(station.id);
    if (openMap) {
      setViewMode("map");
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Top Navigation Bar */}
      <header className="h-14 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Radio className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {siteConfig.site.title}
            </h1>
            {siteConfig.site.subtitle && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                {siteConfig.site.subtitle}
              </p>
            )}
          </div>
        </div>

        {/* View Mode Switcher */}
        <nav
          aria-label="มุมมองข้อมูล"
          className="flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5"
        >
          {(
            [
              ["map", "แผนที่", MapIcon],
              ["table", "ตาราง", Table2],
              ["summary", "สรุป", BarChart3],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition ${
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

        {/* Right Actions: AR-01 Apply Link + Theme Toggle */}
        <div className="flex items-center gap-1.5">
          <Link
            href="/apply"
            className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition"
            title="ยื่นแบบคำขอตั้งสถานีเชื่อมโยงโครงข่ายอื่น (AR-01)"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">ยื่นแบบ AR-01</span>
          </Link>

          {currentUser ? (
            <>
              <Link
                href={
                  currentUser.role === "applicant"
                    ? "/my-applications"
                    : "/admin"
                }
                className="h-8 inline-flex items-center px-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition max-w-[140px] truncate"
                title={
                  currentUser.role === "applicant"
                    ? "คำขอ AR-01 ของฉัน"
                    : "เข้าสู่หน้าจัดการระบบ"
                }
              >
                <span className="truncate">{currentUser.name}</span>
              </Link>
              <LogoutButton />
            </>
          ) : (
            <Link
              href="/login"
              className="h-8 inline-flex items-center px-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              title="เข้าสู่ระบบสำหรับผู้ขอ, สมาคมฯ และ กสทช."
            >
              เข้าสู่ระบบ
            </Link>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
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

      {/* Optional Warning Banner (Mock data / Stale cache / Geo error) */}
      {(initialDataset.warning || geoError) && (
        <div className="shrink-0 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {geoError ?? initialDataset.warning}
          </span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="shrink-0 z-10">
        <FilterBar
          filters={filters}
          options={filterOptions}
          totalCount={stations.length}
          filteredCount={filteredStations.length}
          issueCount={issueCount}
          isLocating={isLocating}
          hasUserLocation={userLocation !== null}
          onChange={setFilters}
          onLocateMe={handleLocateMe}
          onClearLocation={() => setUserLocation(null)}
        />
      </div>

      {/* Main Content Area */}
      <main className="relative flex-1 min-h-0">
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
              <div className="absolute bottom-6 right-3 left-3 sm:left-auto sm:w-80 z-10 rounded-xl shadow-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 p-3">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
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
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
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
                          <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400 shrink-0 ml-2">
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
          <StationTableView
            stations={filteredStations}
            distancesById={distancesById}
            selectedStationId={selectedStationId}
            networkColors={siteConfig.map.networkColors}
            onSelectStation={handleSelectStation}
          />
        )}

        {viewMode === "summary" && (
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
    </div>
  );
}
