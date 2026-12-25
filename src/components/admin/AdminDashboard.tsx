"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Columns3,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Radar,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import type {
  AdminSafeConfigView,
  DefaultBasemapSetting,
  ToggleableColumnKey,
} from "@/data/config-store";
import type { CoverageListItem } from "@/data/coverage-loader";
import type { SessionUser } from "@/data/session";
import { USER_ROLE_LABELS, type UserRecord } from "@/domain/user-types";
import type { StationApplicationRecord } from "@/domain/ar01-types";
import type { FeedbackRecord } from "@/domain/feedback-types";
import { getNetworkColor } from "@/domain/colors";
import { stationsToCsv } from "@/domain/csv";
import type { GatewayDataset } from "@/domain/types";
import {
  COLOR_THEMES,
  type ColorThemeId,
} from "@/domain/themes";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ThemeSelector } from "@/components/theme/ThemeSelector";
import { AdminApplicationsTab } from "./AdminApplicationsTab";
import { AdminAuthEmailTab } from "./AdminAuthEmailTab";
import { AdminExpiringTab } from "./AdminExpiringTab";
import { AdminFeedbackTab } from "./AdminFeedbackTab";
import { AdminUsersTab } from "./AdminUsersTab";

type AdminTab =
  | "sheets"
  | "applications"
  | "expiring"
  | "feedback"
  | "users"
  | "auth_email"
  | "quality"
  | "coverage"
  | "appearance"
  | "columns";

interface AdminDashboardProps {
  currentUser: SessionUser;
  initialConfig: AdminSafeConfigView;
  initialCoverages: CoverageListItem[];
  initialApplications: StationApplicationRecord[];
  initialUsers: UserRecord[];
  initialFeedback: FeedbackRecord[];
  provinces: string[];
  initialDataset: GatewayDataset | null;
  initialDatasetError: string | null;
}

const COLUMN_LABELS: { key: ToggleableColumnKey; label: string; desc: string }[] =
  [
    { key: "keeper", label: "Keeper", desc: "สัญญาณเรียกขานผู้ควบคุมสถานี" },
    { key: "province", label: "Province / Region", desc: "จังหวัดและภูมิภาค" },
    { key: "channel", label: "Channel / Frequency", desc: "รหัสช่อง, ความถี่ และย่าน VHF/UHF" },
    { key: "ctcssTone", label: "CTCSS Tone", desc: "โทนความถี่ใต้เสียงสำหรับเปิดสถานี" },
    { key: "mode", label: "Mode / Linked Network", desc: "Signal Mode และโครงข่ายที่เชื่อมโยง" },
    { key: "status", label: "Status", desc: "Operational Status ของสถานี" },
    { key: "locator", label: "Grid Locator", desc: "รหัสพิกัด Maidenhead Grid Square" },
    { key: "latitude", label: "Latitude", desc: "พิกัดละติจูด (จำเป็นสำหรับปักหมุดบนแผนที่)" },
    { key: "longitude", label: "Longitude", desc: "พิกัดลองจิจูด (จำเป็นสำหรับปักหมุดบนแผนที่)" },
    { key: "licensedDate", label: "Licensed Date", desc: "วันที่ได้รับอนุญาต" },
    { key: "licenseExpireDate", label: "License Expire Date", desc: "วันหมดอายุใบอนุญาต" },
    { key: "coverageArea", label: "Coverage Area", desc: "คำอธิบายพื้นที่ครอบคลุม" },
  ];

export function AdminDashboard({
  currentUser,
  initialConfig,
  initialCoverages,
  initialApplications,
  initialUsers,
  initialFeedback,
  provinces,
  initialDataset,
  initialDatasetError,
}: AdminDashboardProps) {
  const isSuperAdmin = currentUser.role === "admin";
  const [activeTab, setActiveTab] = useState<AdminTab>("applications");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [config, setConfig] = useState<AdminSafeConfigView>(initialConfig);
  const [coverages, setCoverages] =
    useState<CoverageListItem[]>(initialCoverages);
  const [dataset, setDataset] = useState<GatewayDataset | null>(initialDataset);
  const [datasetError, setDatasetError] = useState<string | null>(
    initialDatasetError,
  );

  // Write-only draft for Service Account JSON
  const [serviceAccountDraft, setServiceAccountDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [testResult, setTestResult] = useState<{
    rowCount: number;
    stationCount: number;
    issueCount: number;
    headers: string[];
    serviceAccountEmail: string;
  } | null>(null);

  // New custom network color input
  const [newNetworkName, setNewNetworkName] = useState("");
  const [newNetworkHex, setNewNetworkHex] = useState("#2563eb");

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const detectedNetworks = useMemo(() => {
    const set = new Set<string>([
      "EchoLink",
      "AllStarLink",
      "DMR",
      "YSF",
      "D-STAR",
      "APRS",
      "RoIP",
    ]);
    for (const s of dataset?.stations ?? []) {
      if (s.linkedNetwork && s.linkedNetwork !== "ไม่ระบุ") {
        set.add(s.linkedNetwork);
      }
    }
    for (const k of Object.keys(config.map.networkColors)) {
      set.add(k);
    }
    return Array.from(set).sort();
  }, [dataset, config.map.networkColors]);

  const dirtyStations = useMemo(
    () => (dataset?.stations ?? []).filter((s) => s.qualityIssues.length > 0),
    [dataset],
  );

  const handleSaveConfig = async (extra?: {
    clearServiceAccount?: boolean;
  }) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          site: config.site,
          map: config.map,
          publicColumns: config.publicColumns,
          cache: config.cache,
          sheets: {
            spreadsheetId: config.sheets.spreadsheetId,
            range: config.sheets.range,
            useMockData: config.sheets.useMockData,
            ...(serviceAccountDraft.trim()
              ? { serviceAccountJson: serviceAccountDraft.trim() }
              : {}),
            ...(extra?.clearServiceAccount ? { clearServiceAccount: true } : {}),
          },
        }),
      });
      const data = (await res.json()) as AdminSafeConfigView & {
        error?: string;
      };
      if (!res.ok) {
        showToast("error", data.error ?? "บันทึกการตั้งค่าไม่สำเร็จ");
        return;
      }
      setConfig(data);
      setServiceAccountDraft("");
      showToast("success", "บันทึกการตั้งค่าและล้าง Cache เรียบร้อยแล้ว");
    } catch {
      showToast("error", "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId: config.sheets.spreadsheetId,
          range: config.sheets.range,
          ...(serviceAccountDraft.trim()
            ? { serviceAccountJson: serviceAccountDraft.trim() }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error ?? "ทดสอบการเชื่อมต่อไม่สำเร็จ");
        return;
      }
      setTestResult(data);
      showToast(
        "success",
        `เชื่อมต่อสำเร็จ! พบ ${data.stationCount} สถานี (จุดสังเกต ${data.issueCount} รายการ)`,
      );
    } catch {
      showToast("error", "ไม่สามารถทดสอบการเชื่อมต่อได้");
    } finally {
      setTesting(false);
    }
  };

  const handleForceSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/admin/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error ?? "ซิงค์ข้อมูลไม่สำเร็จ");
        return;
      }
      showToast(
        "success",
        `ซิงค์ข้อมูลใหม่สำเร็จ (${data.stationCount} สถานี จาก ${data.source})`,
      );
      setDatasetError(null);
      // Reload fresh dataset snapshot
      const dsRes = await fetch("/api/stations");
      if (dsRes.ok) {
        setDataset((await dsRes.json()) as GatewayDataset);
      }
    } catch {
      showToast("error", "ซิงค์ข้อมูลไม่สำเร็จ");
    } finally {
      setSyncing(false);
    }
  };

  const handleUploadCoverage = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const formData = new FormData();
      for (const file of Array.from(files)) {
        formData.append("files", file);
      }
      const res = await fetch("/api/admin/coverage", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error ?? "อัปโหลดไฟล์ไม่สำเร็จ");
        return;
      }
      setCoverages(data.items ?? []);
      const okCount = (data.imported ?? []).length;
      const errCount = (data.errors ?? []).length;
      if (errCount > 0) {
        showToast(
          "error",
          `นำเข้าสำเร็จ ${okCount} ไฟล์, ผิดพลาด ${errCount} ไฟล์ (${data.errors[0]?.error})`,
        );
      } else {
        showToast("success", `นำเข้า RF Coverage สำเร็จ ${okCount} สถานี`);
      }
    } catch {
      showToast("error", "อัปโหลดไฟล์ไม่สำเร็จ");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCoverage = async (callsign: string) => {
    try {
      const res = await fetch(
        `/api/admin/coverage?callsign=${encodeURIComponent(callsign)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error ?? "ลบไฟล์ไม่สำเร็จ");
        return;
      }
      setCoverages(data.items ?? []);
      showToast("success", `ลบ Coverage Overlay ของ ${callsign} เรียบร้อยแล้ว`);
    } catch {
      showToast("error", "ลบไฟล์ไม่สำเร็จ");
    }
  };

  const handleExportCsv = () => {
    if (!dataset?.stations.length) {
      showToast("error", "ไม่มีข้อมูลสถานีสำหรับ Export");
      return;
    }
    const csv = stationsToCsv(dataset.stations);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gateway-stations-admin-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col gap-4">
        {/* Unified Headerless Row: 3-line Hamburger + Compact Role Title */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition shrink-0"
              aria-label="เปิดเมนู"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold truncate">
                {isSuperAdmin
                  ? "GatewayMap Admin"
                  : USER_ROLE_LABELS[currentUser.role]}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {currentUser.name}
              </div>
            </div>
          </div>
          <NotificationBell enabled />
        </div>

        {/* Unified Slide-over Drawer Navigation (Desktop & Mobile for ALL roles) */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] h-full p-4 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-y-auto shrink-0 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="text-sm font-bold">เมนูระบบ</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="ปิดเมนู"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1 pb-2 border-b border-slate-200 dark:border-slate-800">
                <Link
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>กลับหน้าแผนที่หลัก</span>
                </Link>
                {isSuperAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        handleForceSync();
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RefreshCw
                        className={`w-4 h-4 shrink-0 ${syncing ? "animate-spin" : ""}`}
                      />
                      <span>Force Sync ข้อมูล Sheet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleExportCsv();
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Export สถานี CSV</span>
                    </button>
                  </>
                )}
              </div>

              {isSuperAdmin && (
                <div className="space-y-4 flex-1">
              {(
                [
                  {
                    group: "งานพิจารณาคำขอ",
                    items: [
                      [
                        "applications",
                        `คำขอ AR-01 (${initialApplications.length})`,
                        FileText,
                      ],
                      [
                        "expiring",
                        "ใบอนุญาตใกล้หมดอายุ",
                        CalendarClock,
                      ],
                      [
                        "feedback",
                        `Feedback ผู้ใช้ (${initialFeedback.length})`,
                        MessageSquare,
                      ],
                    ],
                  },
                  {
                    group: "ผู้ใช้ & การแจ้งเตือน",
                    items: [
                      ["users", `ผู้ใช้ & สมาคมฯ (${initialUsers.length})`, Users],
                      ["auth_email", "SMTP & Social Login", KeyRound],
                    ],
                  },
                  {
                    group: "ข้อมูล & หน้าแผนที่",
                    items: [
                      ["sheets", "Google Sheet", FileSpreadsheet],
                      [
                        "quality",
                        `Cache & คุณภาพ (${dirtyStations.length})`,
                        Database,
                      ],
                      ["coverage", `RF Coverage (${coverages.length})`, Radar],
                      ["appearance", "แผนที่ & หน้าเว็บ", MapIcon],
                      ["columns", "Public Columns", Columns3],
                    ],
                  },
                ] as const
              ).map((sec) => (
                <div key={sec.group} className="space-y-1">
                  <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {sec.group}
                  </div>
                  {sec.items.map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-left transition ${
                        activeTab === id
                          ? "bg-blue-600 text-white shadow-xs"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              ))}
              </div>
            )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <ThemeSelector />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <LogOut className="w-4 h-4" />
                  <span>ออกจากระบบ</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace Content */}
        <div className="flex-1 min-w-0 space-y-5">
          {/* Toast feedback */}
          {toast && (
            <div
              className={`rounded-xl px-4 py-3 text-sm border flex items-center gap-2 ${
                toast.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                  : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              }`}
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
          )}

          {/* Dataset error banner */}
          {datasetError && (
            <div className="rounded-xl px-4 py-3 text-xs bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200">
              สถานะการโหลดข้อมูลล่าสุด: {datasetError}
            </div>
          )}

        {/* TAB: Expiring Licenses */}
        {isSuperAdmin && activeTab === "expiring" && (
          <AdminExpiringTab
            applications={initialApplications}
            stations={dataset?.stations ?? []}
            isSuperAdmin={isSuperAdmin}
            onNotify={showToast}
          />
        )}

        {/* TAB: User Feedback (Super Admin only) */}
        {isSuperAdmin && activeTab === "feedback" && (
          <AdminFeedbackTab
            initialItems={initialFeedback}
            onNotify={showToast}
          />
        )}

        {/* TAB 1: Google Sheet Connection */}
        {activeTab === "sheets" && (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold">
                การเชื่อมต่อ Google Sheet (Single Source of Truth)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ค่าที่บันทึกในหน้านี้จะถูกเก็บใน Persistent Volume และมีลำดับความสำคัญเหนือค่าใน Environment Variables
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Google Spreadsheet ID
                </label>
                <input
                  type="text"
                  value={config.sheets.spreadsheetId}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      sheets: { ...config.sheets, spreadsheetId: e.target.value },
                    })
                  }
                  placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Sheet Tab &amp; Range
                </label>
                <input
                  type="text"
                  value={config.sheets.range}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      sheets: { ...config.sheets, range: e.target.value },
                    })
                  }
                  placeholder="Sheet1!A:O หรือ A:O"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={config.sheets.useMockData}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    sheets: { ...config.sheets, useMockData: e.target.checked },
                  })
                }
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>บังคับใช้ข้อมูลตัวอย่าง (Mock Data Mode)</span>
            </label>

            {/* Service Account JSON (Write-only encrypted) */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="text-xs font-semibold">
                    Google Service Account JSON (เข้ารหัส AES-256-GCM)
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    สถานะ:{" "}
                    {config.sheets.hasServiceAccount ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        เชื่อมต่อแล้ว ({config.sheets.serviceAccountEmail}) — แหล่งที่มา:{" "}
                        {config.sheets.serviceAccountSource === "admin"
                          ? "บันทึกใน Admin"
                          : "Environment Variable"}
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        ยังไม่ได้ตั้งค่า
                      </span>
                    )}
                  </div>
                </div>
                {config.sheets.serviceAccountSource === "admin" && (
                  <button
                    type="button"
                    onClick={() => handleSaveConfig({ clearServiceAccount: true })}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    ล้างคีย์ที่บันทึกไว้
                  </button>
                )}
              </div>

              <textarea
                rows={4}
                value={serviceAccountDraft}
                onChange={(e) => setServiceAccountDraft(e.target.value)}
                placeholder='วางเนื้อหาไฟล์ Service Account JSON ที่นี่เพื่อตั้งค่าใหม่หรือแทนที่ของเดิม (ระบบจะไม่ส่ง private_key กลับมาแสดงอีก)...'
                className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {testResult && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-xs space-y-1.5">
                <div className="font-semibold text-emerald-800 dark:text-emerald-200">
                  ผลการทดสอบการเชื่อมต่อสำเร็จ
                </div>
                <div>
                  Service Account:{" "}
                  <span className="font-mono">{testResult.serviceAccountEmail}</span>
                </div>
                <div>
                  จำนวนแถวใน Sheet: <strong>{testResult.rowCount}</strong> | แปลงเป็นสถานีได้:{" "}
                  <strong>{testResult.stationCount}</strong> | พบจุดสังเกตพิกัด:{" "}
                  <strong>{testResult.issueCount}</strong>
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  Headers ที่พบ: {testResult.headers.join(", ")}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleSaveConfig()}
                disabled={saving}
                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}</span>
              </button>

              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testing}
                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition"
              >
                <span>{testing ? "กำลังทดสอบ..." : "Test Connection"}</span>
              </button>
            </div>
          </section>
        )}

        {/* TAB: AR-01 Applications */}
        {activeTab === "applications" && (
          <AdminApplicationsTab
            currentUser={currentUser}
            initialItems={initialApplications}
            onNotify={showToast}
          />
        )}

        {/* TAB: Users & Associations */}
        {isSuperAdmin && activeTab === "users" && (
          <AdminUsersTab
            initialUsers={initialUsers}
            provinces={provinces}
            onNotify={showToast}
          />
        )}

        {/* TAB: SMTP & Social Login */}
        {isSuperAdmin && activeTab === "auth_email" && (
          <AdminAuthEmailTab
            config={config}
            onChangeConfig={setConfig}
            onNotify={showToast}
          />
        )}

        {/* TAB 2: Cache & Data Quality */}
        {activeTab === "quality" && (
          <section className="space-y-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold">ตั้งค่า Cache &amp; การตรวจสอบพิกัด</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Cache TTL (วินาที) — ค่าเริ่มต้น 300 (5 นาที)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={86400}
                    value={config.cache.ttlSeconds}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        cache: {
                          ...config.cache,
                          ttlSeconds: Number(e.target.value),
                        },
                      })
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    ระยะแจ้งเตือนพิกัดห่างจาก Grid Locator (กม.)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={config.cache.mismatchThresholdKm}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        cache: {
                          ...config.cache,
                          mismatchThresholdKm: Number(e.target.value),
                        },
                      })
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    ระยะปลอดภัย Co-channel ความถี่เดียวกัน (กม.)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={config.cache.coChannelMinKm}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        cache: {
                          ...config.cache,
                          coChannelMinKm: Number(e.target.value),
                        },
                      })
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    ระยะปลอดภัยช่องข้างเคียง ±12.5 kHz (กม.)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={config.cache.adjacentChannelMinKm}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        cache: {
                          ...config.cache,
                          adjacentChannelMinKm: Number(e.target.value),
                        },
                      })
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ซิงค์ล่าสุด:{" "}
                  <span className="font-mono">
                    {dataset?.fetchedAt
                      ? new Date(dataset.fetchedAt).toLocaleString("th-TH")
                      : "-"}
                  </span>{" "}
                  (แหล่งข้อมูล: {dataset?.source ?? "-"})
                </span>
                <button
                  type="button"
                  onClick={() => handleSaveConfig()}
                  disabled={saving}
                  className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}</span>
                </button>
              </div>
            </div>

            {/* Dirty Data Inspector */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold">
                  Dirty Data Inspector ({dirtyStations.length} รายการ)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  รายการแถวใน Google Sheet ที่พิกัดว่าง, ใช้ค่า Fallback จาก Grid Locator หรือพิกัดห่างจาก Grid Locator เกินกำหนด
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="px-4 py-2.5">แถวที่</th>
                      <th className="px-4 py-2.5">Callsign</th>
                      <th className="px-4 py-2.5">จังหวัด</th>
                      <th className="px-4 py-2.5">Locator</th>
                      <th className="px-4 py-2.5">Lat, Lng</th>
                      <th className="px-4 py-2.5">รายละเอียดปัญหา</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dirtyStations.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-emerald-600 dark:text-emerald-400"
                        >
                          ไม่พบปัญหาพิกัดข้อมูลในชุดข้อมูลปัจจุบัน
                        </td>
                      </tr>
                    ) : (
                      dirtyStations.map((s) => (
                        <tr key={s.id}>
                          <td className="px-4 py-2.5 font-mono">#{s.rowNumber}</td>
                          <td className="px-4 py-2.5 font-mono font-semibold">
                            {s.callsign}
                          </td>
                          <td className="px-4 py-2.5">{s.province}</td>
                          <td className="px-4 py-2.5 font-mono">{s.locator}</td>
                          <td className="px-4 py-2.5 font-mono">
                            {s.latitude !== null && s.longitude !== null
                              ? `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`
                              : "-"}
                          </td>
                          <td className="px-4 py-2.5 text-amber-700 dark:text-amber-300">
                            {s.qualityIssues.map((i) => i.message).join("; ")}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: RF Coverage Manager */}
        {activeTab === "coverage" && (
          <section className="space-y-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold">
                  อัปโหลด Radio Mobile Coverage (.zip)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  เลือกไฟล์ `.zip` จาก Radio Mobile ได้หลายไฟล์พร้อมกัน ระบบจะแตกไฟล์ภาพ `.png`, อ่านกรอบพิกัด `&lt;LatLonBox&gt;` จาก `.kml` และจับคู่กับ Callsign อัตโนมัติ (หากชื่อซ้ำจะเขียนทับของเดิม)
                </p>
              </div>

              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-500 p-8 cursor-pointer transition">
                <Upload className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                <span className="text-sm font-medium">
                  {uploading
                    ? "กำลังแตกไฟล์และนำเข้า..."
                    : "คลิกเพื่อเลือกไฟล์ Radio Mobile .zip (รองรับหลายไฟล์)"}
                </span>
                <span className="text-xs text-slate-500">
                  เก็บถาวรใน Persistent Volume และแสดงบนแผนที่ทันทีโดยไม่ต้อง Rebuild
                </span>
                <input
                  type="file"
                  accept=".zip"
                  multiple
                  disabled={uploading}
                  onChange={(e) => handleUploadCoverage(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold">
                  Coverage Overlays ทั้งหมด ({coverages.length} สถานี)
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {coverages.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-slate-500">
                    ยังไม่มีไฟล์ Coverage Overlay
                  </div>
                ) : (
                  coverages.map((item) => (
                    <div
                      key={item.callsign}
                      className="px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageUrl}
                          alt={item.callsign}
                          className="w-12 h-12 rounded-lg object-contain bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm">
                              {item.callsign}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {item.source === "uploaded" ? "Uploaded" : "Bundled"}
                            </span>
                          </div>
                          {item.description && (
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.description}
                            </div>
                          )}
                          <div className="font-mono text-[11px] text-slate-400">
                            N:{item.bounds.north.toFixed(3)} S:
                            {item.bounds.south.toFixed(3)} E:
                            {item.bounds.east.toFixed(3)} W:
                            {item.bounds.west.toFixed(3)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/?station=${encodeURIComponent(item.callsign)}`}
                          className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          ดูบนแผนที่
                        </Link>
                        {item.source === "uploaded" && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCoverage(item.callsign)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="ลบ Coverage Overlay"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: Map & Site Appearance */}
        {activeTab === "appearance" && (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-bold">ตั้งค่าหน้าเว็บและแผนที่เริ่มต้น</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  ชื่อเว็บไซต์
                </label>
                <input
                  type="text"
                  value={config.site.title}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      site: { ...config.site, title: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  คำอธิบายสั้น (Subtitle)
                </label>
                <input
                  type="text"
                  value={config.site.subtitle}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      site: { ...config.site, subtitle: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium mb-1.5">
                  ลิงก์ &quot;แจ้งแก้ไขข้อมูลสถานี&quot; (Google Form / LINE / Email — เว้นว่างหากไม่แสดง)
                </label>
                <input
                  type="url"
                  value={config.site.reportIssueUrl}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      site: { ...config.site, reportIssueUrl: e.target.value },
                    })
                  }
                  placeholder="https://forms.gle/..."
                  className={inputClass}
                />
              </div>

              <div className="md:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="block text-xs font-bold">
                  ธีมสีเริ่มต้นของเว็บไซต์ (2027 Palette)
                </label>
                <p className="text-[11px] text-slate-500">
                  ใช้เป็นสีเริ่มต้นสำหรับผู้เข้าชมใหม่ (ผู้ใช้สามารถเลือกเปลี่ยนธีมเองได้จากเมนู 3 ขีด)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {COLOR_THEMES.map((t) => {
                    const active = config.site.defaultColorTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setConfig({
                            ...config,
                            site: {
                              ...config.site,
                              defaultColorTheme: t.id as ColorThemeId,
                            },
                          });
                          document.documentElement.setAttribute(
                            "data-color-theme",
                            t.id,
                          );
                        }}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border text-left transition ${
                          active
                            ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/20"
                            : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-lg shrink-0 shadow-xs mt-0.5"
                          style={{
                            background: `linear-gradient(135deg, ${t.swatch}, ${t.accent})`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {t.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            {t.tagline}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  แผนที่ฐานเริ่มต้น
                </label>
                <select
                  value={config.map.defaultBasemap}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      map: {
                        ...config.map,
                        defaultBasemap: e.target.value as DefaultBasemapSetting,
                      },
                    })
                  }
                  className={inputClass}
                >
                  <option value="auto">อัตโนมัติ (ตามธีม)</option>
                  <option value="osm">OpenStreetMap (ฟรี)</option>
                  <option value="osm-dark">OSM โหมดมืด</option>
                  <option value="openfreemap">OpenFreeMap Vector</option>
                  <option value="topo">ภูมิประเทศ OpenTopoMap</option>
                  <option value="satellite">ดาวเทียม (Esri)</option>
                </select>
              </div>

              <div className="sm:col-span-3 rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.map.pdpaLocationPrivacy}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        map: {
                          ...config.map,
                          pdpaLocationPrivacy: e.target.checked,
                        },
                      })
                    }
                    className="mt-0.5 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      โหมดปกปิดพิกัดจริงตาม PDPA (Blurred Zone)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      แสดงเป็นวงกลมพื้นที่โดยประมาณขนาดหลากหลาย (เล็ก–ใหญ่) รอบพิกัดสถานี หรือขอบเขตคลื่น RF แทนหมุดจุดเดียว และซ่อนตัวเลข Lat/Long บนหน้าสาธารณะ
                    </div>
                  </div>
                </label>

                <div className="shrink-0 w-full sm:w-36">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    รัศมีวงกลม (กม.)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={25}
                    step={0.5}
                    disabled={!config.map.pdpaLocationPrivacy}
                    value={config.map.pdpaBlurRadiusKm}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        map: {
                          ...config.map,
                          pdpaBlurRadiusKm: Number(e.target.value) || 4.5,
                        },
                      })
                    }
                    className={`${inputClass} disabled:opacity-50`}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Center Latitude
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={config.map.defaultCenterLat}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      map: {
                        ...config.map,
                        defaultCenterLat: Number(e.target.value),
                      },
                    })
                  }
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Center Longitude
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={config.map.defaultCenterLng}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      map: {
                        ...config.map,
                        defaultCenterLng: Number(e.target.value),
                      },
                    })
                  }
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Default Zoom
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  max={18}
                  value={config.map.defaultZoom}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      map: {
                        ...config.map,
                        defaultZoom: Number(e.target.value),
                      },
                    })
                  }
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {/* Linked Network Colors */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="text-xs font-semibold">
                สีหมุดของแต่ละ Linked Network
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {detectedNetworks.map((net) => {
                  const effectiveHex = getNetworkColor(
                    net,
                    config.map.networkColors,
                  ).hex;
                  return (
                    <div
                      key={net}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                    >
                      <span className="text-xs font-medium truncate">{net}</span>
                      <input
                        type="color"
                        value={effectiveHex}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            map: {
                              ...config.map,
                              networkColors: {
                                ...config.map.networkColors,
                                [net]: e.target.value,
                              },
                            },
                          })
                        }
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 max-w-md pt-1">
                <input
                  type="text"
                  value={newNetworkName}
                  onChange={(e) => setNewNetworkName(e.target.value)}
                  placeholder="เพิ่มชื่อ Linked Network อื่น..."
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <input
                  type="color"
                  value={newNetworkHex}
                  onChange={(e) => setNewNetworkHex(e.target.value)}
                  className="w-9 h-9 rounded cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newNetworkName.trim()) return;
                    setConfig({
                      ...config,
                      map: {
                        ...config.map,
                        networkColors: {
                          ...config.map.networkColors,
                          [newNetworkName.trim()]: newNetworkHex,
                        },
                      },
                    });
                    setNewNetworkName("");
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  เพิ่ม
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleSaveConfig()}
                disabled={saving}
                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}</span>
              </button>
            </div>
          </section>
        )}

        {/* TAB 5: Public Column Allowlist */}
        {activeTab === "columns" && (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold">
                Public Column Allowlist (ควบคุมการเปิดเผยข้อมูลฝั่ง Server)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                คอลัมน์ที่ปิดจะถูกตัดทิ้งตั้งแต่ฝั่ง Server ไม่ถูกส่งไปยังหน้าเว็บสาธารณะและ API `/api/stations`
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Locked Callsign row */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 opacity-80">
                <div>
                  <div className="text-sm font-semibold">Call sign (ล็อกไว้)</div>
                  <div className="text-xs text-slate-500">
                    สัญญาณเรียกขานหลักของสถานี — จำเป็นต้องเปิดเสมอ
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked
                  disabled
                  className="w-4 h-4 rounded"
                />
              </div>

              {COLUMN_LABELS.map((col) => (
                <label
                  key={col.key}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition"
                >
                  <div>
                    <div className="text-sm font-semibold">{col.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {col.desc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.publicColumns[col.key]}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        publicColumns: {
                          ...config.publicColumns,
                          [col.key]: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                </label>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleSaveConfig()}
                disabled={saving}
                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}</span>
              </button>
            </div>
          </section>
        )}
        </div>
      </div>
    </div>
  );
}
