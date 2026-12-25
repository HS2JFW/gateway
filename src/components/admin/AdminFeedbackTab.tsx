"use client";

import { useState } from "react";
import { MessageSquare, Save, Trash2 } from "lucide-react";
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  type FeedbackRecord,
  type FeedbackStatus,
} from "@/domain/feedback-types";

interface AdminFeedbackTabProps {
  initialItems: FeedbackRecord[];
  onNotify: (type: "success" | "error", text: string) => void;
}

const STATUS_BADGE: Record<FeedbackStatus, string> = {
  new: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  in_progress:
    "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
  resolved:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
};

export function AdminFeedbackTab({
  initialItems,
  onNotify,
}: AdminFeedbackTabProps) {
  const [items, setItems] = useState<FeedbackRecord[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = statusFilter
    ? items.filter((i) => i.status === statusFilter)
    : items;

  const handleSave = async (item: FeedbackRecord) => {
    setBusyId(item.id);
    try {
      const res = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          status: item.status,
          adminNote: item.adminNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "อัปเดต Feedback ไม่สำเร็จ");
        return;
      }
      setItems((prev) => prev.map((i) => (i.id === item.id ? data.item : i)));
      onNotify("success", "บันทึกสถานะ Feedback เรียบร้อยแล้ว");
    } catch {
      onNotify("error", "อัปเดต Feedback ไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/feedback?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        onNotify("error", "ลบ Feedback ไม่สำเร็จ");
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== id));
      onNotify("success", "ลบรายการ Feedback เรียบร้อยแล้ว");
    } catch {
      onNotify("error", "ลบ Feedback ไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-bold">
            Feedback จากผู้ใช้งาน ({filtered.length})
          </h2>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
        >
          <option value="">ทุกสถานะ</option>
          {(Object.entries(FEEDBACK_STATUS_LABELS) as [FeedbackStatus, string][]).map(
            ([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ),
          )}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-400">
          ยังไม่มี Feedback จากผู้ใช้งาน
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                      {FEEDBACK_CATEGORY_LABELS[item.category]}
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full border font-semibold ${STATUS_BADGE[item.status]}`}
                    >
                      {FEEDBACK_STATUS_LABELS[item.status]}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {new Date(item.createdAt).toLocaleString("th-TH")}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white pt-1">
                    {item.subject}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="ลบรายการนี้"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3">
                {item.message}
              </p>

              <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  ผู้แจ้ง:{" "}
                  <strong>
                    {item.reporterCallsign || item.reporterName || "ไม่ระบุ"}
                  </strong>
                </span>
                {item.reporterEmail && <span>อีเมล: {item.reporterEmail}</span>}
                <span className="font-mono">หน้า: {item.pagePath}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                <select
                  value={item.status}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((i) =>
                        i.id === item.id
                          ? { ...i, status: e.target.value as FeedbackStatus }
                          : i,
                      ),
                    )
                  }
                  className="sm:col-span-3 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {(
                    Object.entries(FEEDBACK_STATUS_LABELS) as [
                      FeedbackStatus,
                      string,
                    ][]
                  ).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={item.adminNote}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((i) =>
                        i.id === item.id
                          ? { ...i, adminNote: e.target.value }
                          : i,
                      ),
                    )
                  }
                  placeholder="บันทึกหมายเหตุผู้พัฒนา..."
                  className="sm:col-span-7 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleSave(item)}
                  className="sm:col-span-2 h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>บันทึก</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
