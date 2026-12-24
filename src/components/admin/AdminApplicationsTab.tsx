"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  History,
  Lock,
  Mail,
  PenTool,
  RotateCcw,
  Save,
  Stamp,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import type { SessionUser } from "@/data/session";
import { FrequencyCoordinationCard } from "@/components/rf/FrequencyCoordinationCard";
import { PropagationPreviewCard } from "@/components/rf/PropagationPreviewCard";
import { ApprovalProgressBar } from "@/components/workflow/ApprovalProgressBar";
import { SignaturePadModal } from "@/components/workflow/SignaturePadModal";
import {
  AR01_ANALOG_FREQUENCIES,
  AR01_CTCSS_TONE_OPTIONS,
  AR01_DIGITAL_FREQUENCIES,
  AR01_FREQUENCY_OPTIONS,
} from "@/domain/ar01-frequencies";
import {
  APPLICATION_REASON_LABELS,
  APPLICATION_STATUS_LABELS,
  STATION_TYPE_LABELS,
  applicationsToCsv,
  computeLicenseExpiryIso,
  formatThaiBuddhistDate,
  isAssociationSectionLocked,
  isNbtcSectionLocked,
  toDateInputValue,
  type ApplicationEvent,
  type ApplicationStatus,
  type StationApplicationRecord,
} from "@/domain/ar01-types";

interface AdminApplicationsTabProps {
  currentUser: SessionUser;
  initialItems: StationApplicationRecord[];
  onNotify: (type: "success" | "error", text: string) => void;
}

const STATUS_BADGE: Record<ApplicationStatus, string> = {
  submitted:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  association_approved:
    "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800",
  association_rejected:
    "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
  nbtc_revision_requested:
    "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800",
  license_issued:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  nbtc_rejected:
    "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
};

export function AdminApplicationsTab({
  currentUser,
  initialItems,
  onNotify,
}: AdminApplicationsTabProps) {
  const [items, setItems] = useState<StationApplicationRecord[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selectedRef, setSelectedRef] = useState<string | null>(
    initialItems[0]?.referenceCode ?? null,
  );
  const [events, setEvents] = useState<ApplicationEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [detailTab, setDetailTab] = useState<
    "action" | "details" | "rf" | "history"
  >("action");
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");

  // License upload form draft & NBTC revision note
  const [licNumber, setLicNumber] = useState("");
  const [licCallsign, setLicCallsign] = useState("");
  const [licFreq, setLicFreq] = useState("");
  const [licCtcss, setLicCtcss] = useState("");
  const [licDate, setLicDate] = useState("");
  const [licExpire, setLicExpire] = useState("");
  const [licFile, setLicFile] = useState<File | null>(null);
  const [revisionReason, setRevisionReason] = useState("");
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [assetBusy, setAssetBusy] = useState(false);
  const [hasLatestSignature, setHasLatestSignature] = useState(false);
  const [hasLatestStamp, setHasLatestStamp] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (q) {
        const hay = [
          item.referenceCode,
          item.payload.applicantCallsign,
          item.payload.applicantName,
          item.payload.stationProvince,
          item.payload.expectedFrequency1,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, statusFilter, search]);

  const selected = useMemo(
    () => items.find((i) => i.referenceCode === selectedRef) ?? null,
    [items, selectedRef],
  );

  // Sync license draft & load events when selected application changes
  useEffect(() => {
    if (!selected) {
      setEvents([]);
      return;
    }
    setLicNumber(selected.license?.licenseNumber ?? "");
    setLicCallsign(
      selected.license?.stationCallsign || selected.payload.applicantCallsign,
    );
    setLicFreq(
      selected.license?.assignedFrequency || selected.payload.expectedFrequency1,
    );
    setLicCtcss(selected.license?.ctcssTone ?? "");
    setLicDate(selected.license?.licensedDate ?? "");
    setLicExpire(selected.license?.licenseExpireDate ?? "");
    setLicFile(null);
    setRevisionReason(
      selected.status === "nbtc_revision_requested" ? selected.adminNote : "",
    );

    let cancelled = false;
    fetch(
      `/api/workflow/applications?ref=${encodeURIComponent(selected.referenceCode)}`,
    )
      .then((r) => r.json())
      .then((d: { events?: ApplicationEvent[] }) => {
        if (!cancelled) setEvents(d.events ?? []);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.referenceCode, selected?.updatedAt]);

  const updateSelectedLocal = (
    updater: (r: StationApplicationRecord) => StationApplicationRecord,
  ) => {
    if (!selectedRef) return;
    setItems((prev) =>
      prev.map((item) =>
        item.referenceCode === selectedRef ? updater(item) : item,
      ),
    );
  };

  const canDoAssociation =
    currentUser.role === "admin" || currentUser.role === "control_association";
  const canDoNbtc =
    currentUser.role === "admin" || currentUser.role === "nbtc_officer";

  useEffect(() => {
    if (!canDoAssociation) return;
    let cancelled = false;
    fetch("/api/workflow/association-assets/latest")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { hasLatestSignature?: boolean; hasLatestStamp?: boolean } | null) => {
        if (!cancelled && d) {
          setHasLatestSignature(Boolean(d.hasLatestSignature));
          setHasLatestStamp(Boolean(d.hasLatestStamp));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canDoAssociation]);

  const handleUploadAssociationAsset = async (
    kind: "signature" | "stamp",
    file: File,
  ) => {
    if (!selected) return;
    setAssetBusy(true);
    try {
      const formData = new FormData();
      formData.append("kind", kind);
      formData.append("file", file);
      const res = await fetch(
        `/api/workflow/applications/${encodeURIComponent(selected.referenceCode)}/association/assets`,
        { method: "POST", body: formData },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "อัปโหลดรูปภาพไม่สำเร็จ");
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.referenceCode === selected.referenceCode ? data.record : i,
        ),
      );
      if (kind === "signature") setHasLatestSignature(true);
      if (kind === "stamp") setHasLatestStamp(true);
      onNotify(
        "success",
        kind === "signature"
          ? "บันทึกลายเซ็นผู้ลงนามลงแบบ AR-01 แล้ว"
          : "บันทึกตราประทับสมาคมลงแบบ AR-01 แล้ว",
      );
    } catch {
      onNotify("error", "อัปโหลดรูปภาพไม่สำเร็จ");
    } finally {
      setAssetBusy(false);
    }
  };

  const handleAssociationAssetAction = async (
    kind: "signature" | "stamp",
    action: "use_latest" | "remove",
  ) => {
    if (!selected) return;
    setAssetBusy(true);
    try {
      const res = await fetch(
        `/api/workflow/applications/${encodeURIComponent(selected.referenceCode)}/association/assets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, action }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "ดำเนินการไม่สำเร็จ");
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.referenceCode === selected.referenceCode ? data.record : i,
        ),
      );
      onNotify(
        "success",
        action === "remove"
          ? kind === "signature"
            ? "ลบลายเซ็นออกจากคำขอนี้แล้ว"
            : "ลบตราประทับออกจากคำขอนี้แล้ว"
          : kind === "signature"
            ? "ดึงลายเซ็นล่าสุดของสมาคมฯ มาใส่ในคำขอนี้แล้ว"
            : "ดึงตราประทับล่าสุดของสมาคมฯ มาใส่ในคำขอนี้แล้ว",
      );
    } catch {
      onNotify("error", "ดำเนินการไม่สำเร็จ");
    } finally {
      setAssetBusy(false);
    }
  };

  const handleAssociationAction = async (
    action: "save_draft" | "approve" | "reject",
  ) => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/workflow/applications/${encodeURIComponent(selected.referenceCode)}/association`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            association: {
              ...selected.association,
              associationName:
                selected.association.associationName ||
                currentUser.associationName,
            },
            reason: selected.association.opinion,
            adminNote: selected.adminNote,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "ดำเนินการไม่สำเร็จ");
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.referenceCode === selected.referenceCode ? data.record : i,
        ),
      );
      if (action === "approve") {
        const mailMsg = data.email?.sent
          ? `และส่งอีเมลแจ้ง กสทช. (${data.email.recipients.join(", ")}) แล้ว`
          : `(หมายเหตุอีเมล: ${data.email?.error ?? "ยังไม่ได้ตั้งค่า SMTP"})`;
        onNotify("success", `สมาคมฯ อนุมัติคำขอแล้ว ${mailMsg}`);
      } else if (action === "reject") {
        onNotify("success", "บันทึกผลการไม่อนุมัติเรียบร้อยแล้ว");
      } else {
        onNotify("success", "บันทึกร่างส่วนที่ 9–10 เรียบร้อยแล้ว");
      }
    } catch {
      onNotify("error", "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setBusy(false);
    }
  };

  const handleIssueLicense = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const formData = new FormData();
      if (licFile) formData.append("file", licFile);
      formData.append("licenseNumber", licNumber);
      formData.append("stationCallsign", licCallsign);
      formData.append("assignedFrequency", licFreq);
      formData.append("ctcssTone", licCtcss);
      formData.append("licensedDate", licDate);
      formData.append("licenseExpireDate", licExpire);

      const res = await fetch(
        `/api/workflow/applications/${encodeURIComponent(selected.referenceCode)}/license`,
        { method: "POST", body: formData },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "ออกใบอนุญาตไม่สำเร็จ");
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.referenceCode === selected.referenceCode ? data.record : i,
        ),
      );
      setLicFile(null);
      const mailMsg = data.email?.sent
        ? `และส่งสำเนาใบอนุญาตไปยัง ${data.email.recipients.join(", ")} แล้ว`
        : `(หมายเหตุอีเมล: ${data.email?.error ?? "ยังไม่ได้ตั้งค่า SMTP"})`;
      onNotify("success", `บันทึกใบอนุญาตเรียบร้อยแล้ว ${mailMsg}`);
    } catch {
      onNotify("error", "ไม่สามารถออกใบอนุญาตได้");
    } finally {
      setBusy(false);
    }
  };

  const handleResendLicenseEmail = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/workflow/applications/${encodeURIComponent(selected.referenceCode)}/license`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "resend_email" }),
        },
      );
      const data = await res.json();
      if (!data.ok) {
        onNotify("error", data.email?.error ?? "ส่งอีเมลซ้ำไม่สำเร็จ");
        return;
      }
      onNotify(
        "success",
        `ส่งอีเมลสำเนาใบอนุญาตซ้ำไปยัง ${data.email.recipients.join(", ")} สำเร็จ`,
      );
    } catch {
      onNotify("error", "ส่งอีเมลซ้ำไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const handleNbtcRequestRevision = async () => {
    if (!selected) return;
    if (!revisionReason.trim()) {
      onNotify("error", "กรุณาระบุรายละเอียดหรือสิ่งที่ต้องให้ผู้ขอแก้ไข");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/workflow/applications/${encodeURIComponent(selected.referenceCode)}/license`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "request_revision",
            reason: revisionReason.trim(),
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "ส่งกลับให้ผู้ขอแก้ไขไม่สำเร็จ");
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.referenceCode === selected.referenceCode ? data.record : i,
        ),
      );
      const mailMsg = data.email?.sent
        ? `และส่งอีเมลแจ้งผู้ขอ (${data.email.recipients.join(", ")}) แล้ว`
        : `(หมายเหตุอีเมล: ${data.email?.error ?? "ยังไม่ได้ตั้งค่า SMTP"})`;
      onNotify("success", `ส่งกลับคำขอให้ผู้ขอแก้ไขแล้ว ${mailMsg}`);
    } catch {
      onNotify("error", "ส่งกลับให้ผู้ขอแก้ไขไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const handleNbtcReject = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/workflow/applications/${encodeURIComponent(selected.referenceCode)}/license`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "reject",
            reason: selected.adminNote || "ไม่ผ่านการพิจารณาจาก กสทช.",
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "ดำเนินการไม่สำเร็จ");
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.referenceCode === selected.referenceCode ? data.record : i,
        ),
      );
      onNotify("success", "บันทึกผลการพิจารณาไม่อนุมัติเรียบร้อยแล้ว");
    } catch {
      onNotify("error", "ดำเนินการไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (ref: string) => {
    try {
      const res = await fetch(
        `/api/admin/applications?ref=${encodeURIComponent(ref)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        onNotify("error", "ลบคำขอไม่สำเร็จ");
        return;
      }
      const next = items.filter((i) => i.referenceCode !== ref);
      setItems(next);
      if (selectedRef === ref) {
        setSelectedRef(next[0]?.referenceCode ?? null);
      }
      onNotify("success", `ลบคำขอ ${ref} เรียบร้อยแล้ว`);
    } catch {
      onNotify("error", "ลบคำขอไม่สำเร็จ");
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const csv = applicationsToCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ar01-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const inputClass =
    "w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";

  const statusCounts = useMemo(() => {
    let submitted = 0;
    let assocApproved = 0;
    let issued = 0;
    let rejected = 0;
    for (const i of items) {
      if (i.status === "submitted") submitted++;
      else if (i.status === "association_approved") assocApproved++;
      else if (i.status === "license_issued") issued++;
      else rejected++;
    }
    return { submitted, assocApproved, issued, rejected };
  }, [items]);

  return (
    <section className="space-y-4">
      {/* Clickable KPI Status Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(
          [
            ["submitted", "รอสมาคมฯ ตรวจสอบ", statusCounts.submitted, "text-amber-600"],
            ["association_approved", "รอ กสทช. ออกใบอนุญาต", statusCounts.assocApproved, "text-blue-600"],
            ["license_issued", "ออกใบอนุญาตแล้ว", statusCounts.issued, "text-emerald-600"],
            ["", "ทั้งหมด", items.length, "text-slate-900 dark:text-white"],
          ] as const
        ).map(([filterVal, label, count, colorClass]) => (
          <button
            key={label}
            type="button"
            onClick={() => setStatusFilter(statusFilter === filterVal ? "" : filterVal)}
            className={`rounded-2xl bg-white dark:bg-slate-900 border p-3.5 text-left transition ${
              statusFilter === filterVal && filterVal !== ""
                ? "border-blue-500 ring-2 ring-blue-100 dark:ring-blue-950"
                : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
            }`}
          >
            <div className="text-[11px] font-medium text-slate-500">{label}</div>
            <div className={`mt-1 font-mono text-2xl font-bold ${colorClass}`}>
              {count}
            </div>
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[220px]">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขที่คำขอ, Callsign, ชื่อ, จังหวัด..."
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs flex-1 min-w-[180px]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          >
            <option value="">ทุกสถานะ</option>
            {(
              Object.entries(APPLICATION_STATUS_LABELS) as [
                ApplicationStatus,
                string,
              ][]
            ).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {currentUser.role === "admin" && (
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export คำขอ CSV ({filtered.length})</span>
          </button>
        )}
      </div>

      {/* Master-Detail (True List -> Detail screen switch on mobile < lg) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* List */}
        <div
          className={`${
            mobileView === "detail" ? "hidden lg:block" : "block"
          } lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden`}
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500">
            รายการคำขอ AR-01 ({filtered.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[700px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                ยังไม่มีคำขอ AR-01 ในขอบเขตที่รับผิดชอบ
              </div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.referenceCode}
                  type="button"
                  onClick={() => {
                    setSelectedRef(item.referenceCode);
                    setMobileView("detail");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className={`w-full text-left px-4 py-3.5 transition ${
                    selectedRef === item.referenceCode
                      ? "bg-blue-50/80 dark:bg-blue-950/40"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm">
                      {item.license?.stationCallsign || item.payload.applicantCallsign}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full border ${STATUS_BADGE[item.status]}`}
                    >
                      {APPLICATION_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                    {item.payload.applicantName} · จ.{item.payload.stationProvince}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {item.referenceCode}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Detail & Workflow Panels */}
        <div
          className={`${
            mobileView === "list" ? "hidden lg:block" : "block"
          } lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5`}
        >
          {/* Mobile Back to List Button */}
          <button
            type="button"
            onClick={() => setMobileView("list")}
            className="lg:hidden mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>กลับไปรายการคำขอทั้งหมด</span>
          </button>

          {!selected ? (
            <div className="py-16 text-center text-xs text-slate-500">
              เลือกรายการคำขอทางซ้ายเพื่อตรวจสอบและดำเนินการ
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top Header */}
              <div className="flex items-start justify-between gap-3 flex-wrap pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span className="font-mono text-lg font-bold">
                      {selected.payload.applicantCallsign}
                    </span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${STATUS_BADGE[selected.status]}`}
                    >
                      {APPLICATION_STATUS_LABELS[selected.status]}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500 mt-0.5">
                    {selected.referenceCode}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <a
                    href={`/api/applications/${encodeURIComponent(selected.referenceCode)}/pdf`}
                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF AR-01</span>
                  </a>
                  {selected.license?.fileName && (
                    <a
                      href={`/api/licenses/${encodeURIComponent(selected.referenceCode)}`}
                      className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>ไฟล์ใบอนุญาต</span>
                    </a>
                  )}
                  {currentUser.role === "admin" && (
                    <button
                      type="button"
                      onClick={() => handleDelete(selected.referenceCode)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="ลบคำขอนี้"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Visual 5-Step Progress Tracker */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
                <ApprovalProgressBar status={selected.status} compact />
              </div>

              {/* Detail Sub-Tabs */}
              <div className="flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
                {(
                  [
                    ["action", "ดำเนินการอนุมัติ"],
                    ["rf", "ตรวจคลื่น & ความถี่"],
                    ["details", "ข้อมูลแบบ AR-01"],
                    ["history", `ประวัติ (${events.length})`],
                  ] as const
                ).map(([tId, tLabel]) => (
                  <button
                    key={tId}
                    type="button"
                    onClick={() => setDetailTab(tId)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                      detailTab === tId
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    {tLabel}
                  </button>
                ))}
              </div>

              {/* SUB-TAB: Details */}
              {detailTab === "details" && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">ผู้ขอรับอนุญาต: </span>
                    <strong>{selected.payload.applicantName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">อีเมล / โทร: </span>
                    <strong>{selected.payload.email || "-"}</strong> ·{" "}
                    <span className="font-mono">{selected.payload.mobilePhone}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">ประเภทสถานี: </span>
                    <strong>{STATION_TYPE_LABELS[selected.payload.stationType]}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">เหตุผล: </span>
                    <strong>{APPLICATION_REASON_LABELS[selected.payload.reason]}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">จังหวัด / ความถี่ที่ขอ: </span>
                    <strong>
                      {selected.payload.stationProvince} ·{" "}
                      {selected.payload.expectedFrequency1 || "-"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">พิกัด / Grid: </span>
                    <strong className="font-mono">
                      {selected.payload.latitude}, {selected.payload.longitude} (
                      {selected.payload.gridLocator || "-"})
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">เครื่องส่ง / กำลังส่ง: </span>
                    <strong>
                      {selected.payload.txBrand} {selected.payload.txModel} ({selected.payload.txPowerWatts || "-"} W)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ผู้ประสานงานปิดสถานี #1: </span>
                    <strong>
                      {selected.payload.coordinator1.fullName} ({selected.payload.coordinator1.mobilePhone})
                    </strong>
                  </div>
                </div>
              )}

              {/* SUB-TAB: RF Coordination & Propagation */}
              {detailTab === "rf" && (
                <div className="space-y-4">
                  <FrequencyCoordinationCard
                    latitude={selected.payload.latitude}
                    longitude={selected.payload.longitude}
                    stationType={selected.payload.stationType}
                    selectedFreq1={selected.payload.expectedFrequency1}
                    selectedFreq2={selected.payload.expectedFrequency2}
                    excludeReferenceCode={selected.referenceCode}
                  />
                  <PropagationPreviewCard payload={selected.payload} compact />
                </div>
              )}

              {/* SUB-TAB: Approval Actions */}
              {detailTab === "action" && canDoAssociation && (() => {
                const assocLocked = isAssociationSectionLocked(selected.status);
                return (
                <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/30 dark:bg-blue-950/20 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs font-bold text-blue-900 dark:text-blue-200">
                      ขั้นตอนที่ ๒: สมาคมวิทยุสมัครเล่นศูนย์ควบคุมข่ายประจำจังหวัด (ส่วนที่ ๙–๑๐)
                    </div>
                    {assocLocked && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        <Lock className="w-3 h-3" />
                        <span>ดูข้อมูลเท่านั้น</span>
                      </span>
                    )}
                  </div>

                  {assocLocked && (
                    <div className="rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                      คำขอนี้ถูกส่งต่อให้ กสทช. หรือดำเนินการเสร็จสิ้นแล้ว ข้อมูลส่วนที่ ๙–๑๐ ถูกล็อกเป็นแบบดูข้อมูลเท่านั้น ไม่สามารถแก้ไขได้
                    </div>
                  )}

                  <fieldset disabled={assocLocked} className="space-y-3 disabled:opacity-75">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        สมาคมวิทยุสมัครเล่นที่รับเอกสาร
                      </label>
                      <input
                        type="text"
                        value={
                          selected.association.associationName ||
                          currentUser.associationName
                        }
                        onChange={(e) =>
                          updateSelectedLocal((r) => ({
                            ...r,
                            association: {
                              ...r.association,
                              associationName: e.target.value,
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        เลขที่เอกสาร (สำหรับเจ้าหน้าที่)
                      </label>
                      <input
                        type="text"
                        value={selected.association.documentNumber}
                        onChange={(e) =>
                          updateSelectedLocal((r) => ({
                            ...r,
                            association: {
                              ...r.association,
                              documentNumber: e.target.value,
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        ชื่อผู้รับเอกสาร (ตัวบรรจง)
                      </label>
                      <input
                        type="text"
                        value={selected.association.receiverName}
                        onChange={(e) =>
                          updateSelectedLocal((r) => ({
                            ...r,
                            association: {
                              ...r.association,
                              receiverName: e.target.value,
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        วันที่รับเอกสาร
                      </label>
                      <input
                        type="date"
                        value={toDateInputValue(selected.association.receivedDate)}
                        onChange={(e) =>
                          updateSelectedLocal((r) => ({
                            ...r,
                            association: {
                              ...r.association,
                              receivedDate: e.target.value,
                            },
                          }))
                        }
                        className={inputClass}
                      />
                      {selected.association.receivedDate && (
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          พ.ศ.: {formatThaiBuddhistDate(selected.association.receivedDate)}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        ชื่อผู้ลงนามให้ความเห็น (ส่วนที่ 9)
                      </label>
                      <input
                        type="text"
                        value={selected.association.signerName}
                        onChange={(e) =>
                          updateSelectedLocal((r) => ({
                            ...r,
                            association: {
                              ...r.association,
                              signerName: e.target.value,
                            },
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        วันที่ลงนาม
                      </label>
                      <input
                        type="date"
                        value={toDateInputValue(selected.association.signedDate)}
                        onChange={(e) =>
                          updateSelectedLocal((r) => ({
                            ...r,
                            association: {
                              ...r.association,
                              signedDate: e.target.value,
                            },
                          }))
                        }
                        className={inputClass}
                      />
                      {selected.association.signedDate && (
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          พ.ศ.: {formatThaiBuddhistDate(selected.association.signedDate)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      ความเห็นสมาคมฯ (ส่วนที่ 9)
                    </label>
                    <textarea
                      rows={2}
                      value={selected.association.opinion}
                      onChange={(e) =>
                        updateSelectedLocal((r) => ({
                          ...r,
                          association: {
                            ...r.association,
                            opinion: e.target.value,
                          },
                        }))
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      บันทึกข้อความ (ส่วนที่ 10)
                    </label>
                    <textarea
                      rows={2}
                      value={selected.association.memo}
                      onChange={(e) =>
                        updateSelectedLocal((r) => ({
                          ...r,
                          association: { ...r.association, memo: e.target.value },
                        }))
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  </fieldset>

                  {/* Signer Signature & Association Stamp (Optional, embedded in AR-01 PDF Page 6) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {/* Signer Signature */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <PenTool className="w-3.5 h-3.5 text-blue-600" />
                          <span>ลายเซ็นผู้ลงนาม (ไม่บังคับ)</span>
                        </span>
                        {!assocLocked && selected.association.signerSignatureFile && (
                          <button
                            type="button"
                            disabled={assetBusy}
                            onClick={() =>
                              handleAssociationAssetAction("signature", "remove")
                            }
                            className="text-[11px] text-rose-600 hover:underline"
                          >
                            ลบ
                          </button>
                        )}
                      </div>

                      {selected.association.signerSignatureFile ? (
                        <div className="h-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white flex items-center justify-center p-2">
                          <img
                            src={`/api/workflow/association-assets/${encodeURIComponent(selected.association.signerSignatureFile)}`}
                            alt="ลายเซ็นผู้ลงนาม"
                            className="max-h-16 max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-20 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-center text-[11px] text-slate-400">
                          ยังไม่ได้แนบลายเซ็นผู้ลงนาม
                        </div>
                      )}

                      {!assocLocked && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            disabled={assetBusy}
                            onClick={() => setShowSignaturePad(true)}
                            className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium disabled:opacity-50"
                          >
                            <PenTool className="w-3 h-3" />
                            <span>วาดลายเซ็น</span>
                          </button>
                          <label className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>อัปโหลดรูป</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              disabled={assetBusy}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadAssociationAsset("signature", f);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                          {hasLatestSignature && (
                            <button
                              type="button"
                              disabled={assetBusy}
                              onClick={() =>
                                handleAssociationAssetAction("signature", "use_latest")
                              }
                              className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[11px] font-medium hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-50"
                            >
                              <History className="w-3 h-3" />
                              <span>ใช้ลายเซ็นล่าสุด</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Association Stamp */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <Stamp className="w-3.5 h-3.5 text-indigo-600" />
                          <span>ตราประทับสมาคม (ไม่บังคับ)</span>
                        </span>
                        {!assocLocked && selected.association.associationStampFile && (
                          <button
                            type="button"
                            disabled={assetBusy}
                            onClick={() =>
                              handleAssociationAssetAction("stamp", "remove")
                            }
                            className="text-[11px] text-rose-600 hover:underline"
                          >
                            ลบ
                          </button>
                        )}
                      </div>

                      {selected.association.associationStampFile ? (
                        <div className="h-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-white flex items-center justify-center p-2">
                          <img
                            src={`/api/workflow/association-assets/${encodeURIComponent(selected.association.associationStampFile)}`}
                            alt="ตราประทับสมาคม"
                            className="max-h-16 max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-20 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-center text-[11px] text-slate-400">
                          ยังไม่ได้แนบตราประทับสมาคม (แนะนำ PNG โปร่งใส)
                        </div>
                      )}

                      {!assocLocked && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <label className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>อัปโหลดตราประทับ</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              disabled={assetBusy}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadAssociationAsset("stamp", f);
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                          {hasLatestStamp && (
                            <button
                              type="button"
                              disabled={assetBusy}
                              onClick={() =>
                                handleAssociationAssetAction("stamp", "use_latest")
                              }
                              className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50"
                            >
                              <History className="w-3 h-3" />
                              <span>ใช้ตราประทับล่าสุด</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {!assocLocked && (
                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAssociationAction("approve")}
                      className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; แจ้ง กสทช. ทางอีเมล</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAssociationAction("save_draft")}
                      className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>บันทึกร่าง</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAssociationAction("reject")}
                      className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>ไม่อนุมัติ</span>
                    </button>
                  </div>
                  )}
                </div>
                );
              })()}

              {/* STEP 4–5: NBTC Officer License Issuance & Distribution */}
              {detailTab === "action" && canDoNbtc && (() => {
                const nbtcLocked = isNbtcSectionLocked(selected.status);
                return (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/30 dark:bg-emerald-950/20 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      ขั้นตอนที่ ๔–๕: เจ้าหน้าที่ กสทช. — ออกใบอนุญาต หรือส่งกลับให้ผู้ขอแก้ไข
                    </div>
                    {nbtcLocked && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        <Lock className="w-3 h-3" />
                        <span>ดูข้อมูลเท่านั้น</span>
                      </span>
                    )}
                  </div>

                  {selected.status === "nbtc_revision_requested" && (
                    <div className="rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900 px-3 py-2 text-xs text-orange-800 dark:text-orange-200">
                      <strong>ส่งกลับให้ผู้ขอแก้ไขแล้ว:</strong> {selected.adminNote || "-"} (เมื่อผู้ขอแก้ไขและส่งกลับ คำขอจะส่งตรงกลับมาที่ กสทช. โดยไม่ต้องให้สมาคมฯ อนุมัติซ้ำ)
                    </div>
                  )}

                  {selected.status === "license_issued" && (
                    <div className="rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                      ออกใบอนุญาตเรียบร้อยแล้ว ข้อมูลถูกล็อกเป็นแบบดูข้อมูลเท่านั้น (สามารถกดส่งอีเมลสำเนาใบอนุญาตซ้ำได้)
                    </div>
                  )}

                  {selected.status === "submitted" && (
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                      คำขอนี้ยังรอการตรวจสอบและอนุมัติจากสมาคมวิทยุสมัครเล่นประจำจังหวัดก่อน
                    </div>
                  )}

                  <fieldset disabled={nbtcLocked} className="space-y-3 disabled:opacity-75">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        เลขที่ใบอนุญาต
                      </label>
                      <input
                        type="text"
                        value={licNumber}
                        onChange={(e) => setLicNumber(e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        สัญญาณเรียกขานสถานีที่ได้รับอนุญาต
                      </label>
                      <input
                        type="text"
                        value={licCallsign}
                        onChange={(e) =>
                          setLicCallsign(e.target.value.toUpperCase())
                        }
                        className={`${inputClass} font-mono uppercase`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        ความถี่ / ช่องสัญญาณที่ได้รับอนุญาต
                      </label>
                      <select
                        value={licFreq}
                        onChange={(e) => setLicFreq(e.target.value)}
                        className={`${inputClass} font-mono`}
                      >
                        <option value="">-- เลือกความถี่ / ช่องสัญญาณ --</option>
                        {licFreq &&
                          !AR01_FREQUENCY_OPTIONS.some(
                            (opt) => opt.value === licFreq,
                          ) && (
                            <option value={licFreq}>
                              {licFreq} (ค่าเดิม)
                            </option>
                          )}
                        <optgroup label="Digital (V74–V78, V84–V86)">
                          {AR01_DIGITAL_FREQUENCIES.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.value}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Analog (V79–V83, V87–V89)">
                          {AR01_ANALOG_FREQUENCIES.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.value}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        CTCSS Tone
                      </label>
                      <select
                        value={licCtcss}
                        onChange={(e) => setLicCtcss(e.target.value)}
                        className={`${inputClass} font-mono`}
                      >
                        <option value="">-- ไม่ระบุ / ไม่ใช้โทน --</option>
                        {licCtcss &&
                          !AR01_CTCSS_TONE_OPTIONS.includes(licCtcss) && (
                            <option value={licCtcss}>
                              {licCtcss} (ค่าเดิม)
                            </option>
                          )}
                        {AR01_CTCSS_TONE_OPTIONS.map((tone) => (
                          <option key={tone} value={tone}>
                            {tone}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        วันที่ออกใบอนุญาต
                      </label>
                      <input
                        type="date"
                        value={toDateInputValue(licDate)}
                        onChange={(e) => {
                          const next = e.target.value;
                          setLicDate(next);
                          if (next && !licExpire) {
                            setLicExpire(computeLicenseExpiryIso(next, 2));
                          }
                        }}
                        className={inputClass}
                      />
                      {licDate && (
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          พ.ศ.: {formatThaiBuddhistDate(licDate)}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        วันหมดอายุใบอนุญาต (อายุ 2 ปี)
                      </label>
                      <input
                        type="date"
                        value={toDateInputValue(licExpire)}
                        onChange={(e) => setLicExpire(e.target.value)}
                        className={inputClass}
                      />
                      {licExpire && (
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          พ.ศ.: {formatThaiBuddhistDate(licExpire)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      แนบไฟล์ใบอนุญาต (PDF / JPG / PNG ขนาดไม่เกิน 10 MB)
                    </label>
                    <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-emerald-400 dark:border-emerald-700 bg-white dark:bg-slate-950 cursor-pointer text-xs">
                      <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        {licFile
                          ? licFile.name
                          : selected.license?.originalFileName
                            ? `ไฟล์ปัจจุบัน: ${selected.license.originalFileName} (คลิกเพื่อเปลี่ยน)`
                            : "คลิกเพื่อเลือกไฟล์ใบอนุญาต..."}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        disabled={nbtcLocked}
                        onChange={(e) => setLicFile(e.target.files?.[0] ?? null)}
                        className="hidden"
                      />
                    </label>
                  </div>
                  </fieldset>

                  {!nbtcLocked && (
                    <div className="rounded-xl border border-orange-200 dark:border-orange-900/70 bg-orange-50/50 dark:bg-orange-950/20 p-3 space-y-2">
                      <label className="block text-[11px] font-semibold text-orange-900 dark:text-orange-200">
                        ส่งกลับให้ผู้ขอแก้ไขข้อมูล (หากส่งกลับ ผู้ขอจะส่งตรงกลับมาที่ กสทช. โดยไม่ต้องให้สมาคมฯ อนุมัติซ้ำ)
                      </label>
                      <textarea
                        rows={2}
                        value={revisionReason}
                        onChange={(e) => setRevisionReason(e.target.value)}
                        placeholder="ระบุรายละเอียดหรือจุดที่ต้องให้ผู้ขอแก้ไข เช่น ระบุความสูงสายอากาศเพิ่มเติม หรือเปลี่ยนความถี่..."
                        className="w-full p-2.5 rounded-lg border border-orange-200 dark:border-orange-800 bg-white dark:bg-slate-950 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy || !revisionReason.trim()}
                        onClick={handleNbtcRequestRevision}
                        className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>ส่งกลับให้ผู้ขอแก้ไข</span>
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    {!nbtcLocked && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleIssueLicense}
                        className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold transition"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>บันทึกใบอนุญาต &amp; ส่งสำเนาทางอีเมล</span>
                      </button>
                    )}

                    {selected.status === "license_issued" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleResendLicenseEmail}
                        className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs font-medium"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>ส่งอีเมลสำเนาใบอนุญาตซ้ำ</span>
                      </button>
                    )}

                    {!nbtcLocked && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleNbtcReject}
                        className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>ไม่อนุมัติ</span>
                      </button>
                    )}
                  </div>
                </div>
                );
              })()}

              {/* SUB-TAB: Audit Trail */}
              {detailTab === "history" && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    ประวัติการดำเนินการ (Audit Trail)
                  </div>
                  {events.length === 0 ? (
                    <div className="text-xs text-slate-400 py-6 text-center">
                      ยังไม่มีประวัติการดำเนินการ
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-72 overflow-y-auto">
                      {events.map((ev) => (
                        <div
                          key={ev.id}
                          className="text-xs flex items-start justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                        >
                          <div>
                            <span className="font-semibold">{ev.actorName}</span>{" "}
                            <span className="text-slate-400">({ev.actorRole})</span>:{" "}
                            <span>{ev.detail || ev.action}</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 shrink-0">
                            {new Date(ev.createdAt).toLocaleString("th-TH")}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <SignaturePadModal
        open={showSignaturePad}
        onClose={() => setShowSignaturePad(false)}
        onSave={(file) => {
          setShowSignaturePad(false);
          handleUploadAssociationAsset("signature", file);
        }}
      />
    </section>
  );
}
