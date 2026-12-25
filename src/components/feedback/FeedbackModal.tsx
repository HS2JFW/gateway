"use client";

import { useState } from "react";
import { CheckCircle2, MessageSquarePlus, Send, X } from "lucide-react";
import {
  FEEDBACK_CATEGORY_LABELS,
  type FeedbackCategory,
} from "@/domain/feedback-types";

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
  currentUser?: { name: string; role: string } | null;
}

const CATEGORIES: FeedbackCategory[] = [
  "bug",
  "feature",
  "station_data",
  "other",
];

export function FeedbackModal({
  open,
  onClose,
  currentUser,
}: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [reporterName, setReporterName] = useState(currentUser?.name ?? "");
  const [reporterCallsign, setReporterCallsign] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (!open) return null;

  const handleResetAndClose = () => {
    setSent(false);
    setError(null);
    setSubject("");
    setMessage("");
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subject,
          message,
          reporterName,
          reporterCallsign,
          reporterEmail,
          pagePath:
            typeof window !== "undefined" ? window.location.pathname : "/",
          website: honeypot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "ส่ง Feedback ไม่สำเร็จ");
        return;
      }
      setSent(true);
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
        onClick={handleResetAndClose}
      />
      <div className="relative z-10 w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                ส่ง Feedback ให้ผู้พัฒนา
              </h3>
              <p className="text-[11px] text-slate-500">
                แจ้งปัญหา เสนอแนะฟีเจอร์ หรือแจ้งข้อมูลสถานีผิดพลาด
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sent ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white">
              ได้รับ Feedback ของคุณเรียบร้อยแล้ว
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ขอบคุณสำหรับข้อเสนอแนะ ระบบได้แจ้งเตือนไปยังผู้พัฒนาแล้วครับ
            </p>
            <button
              type="button"
              onClick={handleResetAndClose}
              className="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {/* Honeypot */}
            <input
              type="text"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                ประเภท
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-2 rounded-xl border text-xs font-medium text-left transition ${
                      category === cat
                        ? "border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {FEEDBACK_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                หัวข้อ *
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="สรุปประเด็นสั้นๆ เช่น อยากให้เพิ่ม..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                รายละเอียด *
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="อธิบายปัญหาที่พบ หรือข้อเสนอแนะเพิ่มเติม..."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  ชื่อ / Callsign (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  value={reporterCallsign || reporterName}
                  onChange={(e) => {
                    setReporterCallsign(e.target.value);
                    setReporterName(e.target.value);
                  }}
                  placeholder="เช่น HS2JFW"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  อีเมลติดต่อกลับ (ไม่บังคับ)
                </label>
                <input
                  type="email"
                  value={reporterEmail}
                  onChange={(e) => setReporterEmail(e.target.value)}
                  placeholder="name@example.com"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-10 inline-flex items-center gap-1.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? "กำลังส่ง..." : "ส่ง Feedback"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
