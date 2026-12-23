"use client";

import { useMemo, useState } from "react";
import { Download, FileText, Save, Trash2 } from "lucide-react";
import {
  APPLICATION_REASON_LABELS,
  APPLICATION_STATUS_LABELS,
  STATION_TYPE_LABELS,
  applicationsToCsv,
  type ApplicationStatus,
  type StationApplicationRecord,
} from "@/domain/ar01-types";

interface AdminApplicationsTabProps {
  initialItems: StationApplicationRecord[];
  onNotify: (type: "success" | "error", text: string) => void;
}

const STATUS_BADGE: Record<ApplicationStatus, string> = {
  pending:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  reviewing:
    "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800",
  approved:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  rejected:
    "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
};

export function AdminApplicationsTab({
  initialItems,
  onNotify,
}: AdminApplicationsTabProps) {
  const [items, setItems] = useState<StationApplicationRecord[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selectedRef, setSelectedRef] = useState<string | null>(
    initialItems[0]?.referenceCode ?? null,
  );
  const [saving, setSaving] = useState(false);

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

  const handleSaveReview = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referenceCode: selected.referenceCode,
          status: selected.status,
          adminNote: selected.adminNote,
          association: selected.association,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "บันทึกไม่สำเร็จ");
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.referenceCode === selected.referenceCode ? data.record : i,
        ),
      );
      onNotify("success", `บันทึกการพิจารณาคำขอ ${selected.referenceCode} แล้ว`);
    } catch {
      onNotify("error", "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSaving(false);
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

  return (
    <section className="space-y-4">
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

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export คำขอ CSV ({filtered.length})</span>
        </button>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* List */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500">
            รายการคำขอ AR-01 ({filtered.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                ยังไม่มีคำขอ AR-01 ในฐานข้อมูล
              </div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.referenceCode}
                  type="button"
                  onClick={() => setSelectedRef(item.referenceCode)}
                  className={`w-full text-left px-4 py-3 transition ${
                    selectedRef === item.referenceCode
                      ? "bg-blue-50/80 dark:bg-blue-950/40"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm">
                      {item.payload.applicantCallsign}
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full border ${STATUS_BADGE[item.status]}`}
                    >
                      {APPLICATION_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                    {item.payload.applicantName} · {item.payload.stationProvince}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {item.referenceCode} ·{" "}
                    {new Date(item.createdAt).toLocaleDateString("th-TH")}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Detail & Association Review (Sections 9-10) */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          {!selected ? (
            <div className="py-16 text-center text-xs text-slate-500">
              เลือกรายการคำขอทางซ้ายเพื่อดูรายละเอียดและจัดการ
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 flex-wrap pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="font-mono text-lg font-bold flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>{selected.payload.applicantCallsign}</span>
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {selected.referenceCode}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/applications/${encodeURIComponent(selected.referenceCode)}/pdf`}
                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ดาวน์โหลด PDF AR-01</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete(selected.referenceCode)}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="ลบคำขอนี้"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Submitted Summary */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">ผู้ขอรับอนุญาต: </span>
                  <strong>{selected.payload.applicantName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">โทร / อีเมล: </span>
                  <strong className="font-mono">
                    {selected.payload.mobilePhone}
                  </strong>{" "}
                  {selected.payload.email && `(${selected.payload.email})`}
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
                  <span className="text-slate-500">จังหวัด / ความถี่: </span>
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
                  <span className="text-slate-500">เครื่องส่ง: </span>
                  <strong>
                    {selected.payload.txBrand} {selected.payload.txModel}{" "}
                    {selected.payload.txPowerWatts
                      ? `(${selected.payload.txPowerWatts}W)`
                      : ""}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Closedown #1: </span>
                  <strong>
                    {selected.payload.coordinator1.fullName} (
                    {selected.payload.coordinator1.mobilePhone})
                  </strong>
                </div>
              </div>

              {/* Status & Sections 9-10 (Association Review) */}
              <div className="space-y-3">
                <div className="text-xs font-bold">
                  สถานะคำขอ และส่วนที่ ๙–๑๐ (สำหรับสมาคมฯ / เจ้าหน้าที่)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      สถานะคำขอ
                    </label>
                    <select
                      value={selected.status}
                      onChange={(e) =>
                        updateSelectedLocal((r) => ({
                          ...r,
                          status: e.target.value as ApplicationStatus,
                        }))
                      }
                      className={inputClass}
                    >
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
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      เลขที่เอกสาร (สำหรับเจ้าหน้าที่หน้า 1)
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
                      สมาคมวิทยุสมัครเล่นที่รับเอกสาร (ส่วนที่ 9)
                    </label>
                    <input
                      type="text"
                      value={selected.association.associationName}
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
                      type="text"
                      value={selected.association.receivedDate}
                      onChange={(e) =>
                        updateSelectedLocal((r) => ({
                          ...r,
                          association: {
                            ...r.association,
                            receivedDate: e.target.value,
                          },
                        }))
                      }
                      placeholder="เช่น 23 ธันวาคม 2569"
                      className={inputClass}
                    />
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
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    ความเห็นสมาคมฯ (ส่วนที่ 9 — จะแสดงในหน้า 6 ของ PDF)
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
                    บันทึกข้อความ (ส่วนที่ 10 — จะแสดงในหน้า 6 ของ PDF)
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

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    หมายเหตุภายใน (Admin Note — ไม่แสดงใน PDF)
                  </label>
                  <input
                    type="text"
                    value={selected.adminNote}
                    onChange={(e) =>
                      updateSelectedLocal((r) => ({
                        ...r,
                        adminNote: e.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveReview}
                    className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? "กำลังบันทึก..." : "บันทึกการพิจารณา"}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
