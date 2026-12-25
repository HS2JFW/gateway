"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, X } from "lucide-react";
import type { NotificationItem } from "@/domain/feedback-types";

interface NotificationBellProps {
  enabled: boolean;
  className?: string;
}

export function NotificationBell({
  enabled,
  className = "",
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: NotificationItem[];
        unreadCount?: number;
      };
      setItems(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // ignore network error
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    loadNotifications();
    const timer = window.setInterval(loadNotifications, 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, loadNotifications]);

  if (!enabled) return null;

  const handleMarkAllRead = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          items?: NotificationItem[];
          unreadCount?: number;
        };
        setItems(data.items ?? []);
        setUnreadCount(data.unreadCount ?? 0);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClickItem = async (item: NotificationItem) => {
    if (!item.isRead) {
      fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [item.id] }),
      }).catch(() => {});
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setOpen(false);
  };

  return (
    <div className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadNotifications();
        }}
        className="relative h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
        aria-label="การแจ้งเตือน"
        title="การแจ้งเตือน"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 z-50 sm:w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                การแจ้งเตือน {unreadCount > 0 ? `(${unreadCount})` : ""}
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>อ่านทั้งหมด</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="ปิด"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {items.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-400">
                  ยังไม่มีการแจ้งเตือน
                </div>
              ) : (
                items.map((item) => (
                  <Link
                    key={item.id}
                    href={item.linkUrl || "/"}
                    onClick={() => handleClickItem(item)}
                    className={`block px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      item.isRead
                        ? "opacity-75"
                        : "bg-blue-50/50 dark:bg-blue-950/20"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                        {!item.isRead && (
                          <span className="inline-block w-2 h-2 rounded-full bg-blue-600 mr-1.5 align-middle" />
                        )}
                        {item.title}
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {new Date(item.createdAt).toLocaleDateString("th-TH", {
                          day: "2-digit",
                          month: "2-digit",
                        })}
                      </span>
                    </div>
                    {item.body && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {item.body}
                      </div>
                    )}
                  </Link>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
