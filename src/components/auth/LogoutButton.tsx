"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

interface LogoutButtonProps {
  variant?: "button" | "link";
  className?: string;
}

export function LogoutButton({
  variant = "button",
  className = "",
}: LogoutButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.href = "/";
    }
  };

  if (variant === "link") {
    return (
      <button
        type="button"
        disabled={loading}
        onClick={handleLogout}
        className={`inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50 ${className}`}
      >
        <LogOut className="w-3.5 h-3.5" />
        <span>{loading ? "กำลังออก..." : "ออกจากระบบ"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleLogout}
      className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 transition ${className}`}
      title="ออกจากระบบ"
    >
      <LogOut className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">
        {loading ? "กำลังออก..." : "ออกจากระบบ"}
      </span>
    </button>
  );
}
