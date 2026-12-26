"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FileText,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquarePlus,
  Radio,
  Shield,
  User,
  X,
} from "lucide-react";
import { FeedbackModal } from "@/components/feedback/FeedbackModal";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ThemeSelector } from "@/components/theme/ThemeSelector";

interface MobileHamburgerMenuProps {
  currentUser?: { name: string; role: string } | null;
  activePath?: "/" | "/apply" | "/my-applications";
}

export function MobileHamburgerMenu({
  currentUser,
  activePath,
}: MobileHamburgerMenuProps) {
  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  };

  return (
    <>
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition shrink-0"
          aria-label="เปิดเมนู"
        >
          <Menu className="w-5 h-5" />
        </button>
        <NotificationBell enabled={Boolean(currentUser)} />
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col">
            <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Radio className="w-4 h-4" />
                </div>
                <span className="font-bold text-sm truncate text-slate-900 dark:text-white">
                  GatewayMap
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="ปิดเมนู"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                  activePath === "/"
                    ? "bg-blue-600 text-white"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <MapIcon className="w-4 h-4 shrink-0" />
                <span>แผนที่สถานีเชื่อมโยง</span>
              </Link>

              <Link
                href="/apply"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                  activePath === "/apply"
                    ? "bg-blue-600 text-white"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>ยื่นแบบคำขอ AR-01</span>
              </Link>

              {currentUser && (
                <Link
                  href="/my-applications"
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                    activePath === "/my-applications"
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <User className="w-4 h-4 shrink-0" />
                  <span>คำขอ AR-01 ของฉัน</span>
                </Link>
              )}

              {currentUser && currentUser.role !== "applicant" && (
                <Link
                  href="/admin"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Shield className="w-4 h-4 shrink-0 text-blue-600" />
                  <span>หน้าเจ้าหน้าที่ / Admin</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setFeedbackOpen(true);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
              >
                <MessageSquarePlus className="w-4 h-4 shrink-0 text-blue-600" />
                <span>ส่ง Feedback / แจ้งปัญหา</span>
              </button>

              <div className="pt-3 mt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <ThemeSelector />
                <div className="px-2 flex items-center gap-2 text-[11px] text-slate-500">
                  <Link
                    href="/privacy"
                    onClick={() => setOpen(false)}
                    className="hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    Privacy
                  </Link>
                  <span>·</span>
                  <Link
                    href="/terms"
                    onClick={() => setOpen(false)}
                    className="hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    Terms of Service
                  </Link>
                </div>
              </div>
            </nav>

            <div className="p-3 border-t border-slate-200 dark:border-slate-800 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {currentUser ? (
                <div className="space-y-2">
                  <div className="px-3 text-xs text-slate-500 truncate">
                    ผู้ใช้: <strong className="text-slate-800 dark:text-slate-200">{currentUser.name}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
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

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        currentUser={currentUser}
      />
    </>
  );
}
