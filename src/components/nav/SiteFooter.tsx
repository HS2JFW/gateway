"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SiteFooter() {
  const pathname = usePathname();
  const isMapHome = pathname === "/";

  if (isMapHome) {
    return (
      <footer
        aria-label="ลิงก์ข้อมูลกฎหมายและความเป็นส่วนตัว"
        className="fixed bottom-1.5 left-1/2 -translate-x-1/2 z-20 pointer-events-auto"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/88 dark:bg-slate-900/88 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-sm text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
          <Link
            href="/privacy"
            className="hover:text-blue-600 dark:hover:text-blue-400 transition"
          >
            Privacy Information
          </Link>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <Link
            href="/terms"
            className="hover:text-blue-600 dark:hover:text-blue-400 transition"
          >
            Terms of Service
          </Link>
        </div>
      </footer>
    );
  }

  return (
    <footer
      aria-label="ข้อมูลกฎหมายและความเป็นส่วนตัว"
      className="w-full border-t border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/70 py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
    >
      <div className="max-w-5xl mx-auto flex items-center justify-center gap-x-3 gap-y-1 flex-wrap">
        <span>GatewayMap Thailand</span>
        <span className="text-slate-300 dark:text-slate-700">·</span>
        <Link
          href="/privacy"
          className="hover:text-blue-600 dark:hover:text-blue-400 underline-offset-2 hover:underline transition"
        >
          Privacy Information (นโยบายความเป็นส่วนตัว)
        </Link>
        <span className="text-slate-300 dark:text-slate-700">·</span>
        <Link
          href="/terms"
          className="hover:text-blue-600 dark:hover:text-blue-400 underline-offset-2 hover:underline transition"
        >
          Terms of Service (ข้อกำหนดการใช้งาน)
        </Link>
      </div>
    </footer>
  );
}
