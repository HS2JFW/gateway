"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Lock, Mail, Radio } from "lucide-react";

interface LoginCardProps {
  googleEnabled: boolean;
  lineEnabled: boolean;
  initialError?: string;
  nextPath?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  google_not_configured: "ยังไม่ได้ตั้งค่า Google Login ในหน้า Admin",
  line_not_configured: "ยังไม่ได้ตั้งค่า LINE Login ในหน้า Admin",
  oauth_state_mismatch: "Session OAuth หมดอายุ กรุณาลองเข้าสู่ระบบอีกครั้ง",
  google_token_failed: "ไม่สามารถยืนยันตัวตนกับ Google ได้",
  line_token_failed: "ไม่สามารถยืนยันตัวตนกับ LINE ได้",
  account_disabled: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ",
};

export function LoginCard({
  googleEnabled,
  lineEnabled,
  initialError,
  nextPath,
}: LoginCardProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    initialError ? (ERROR_MESSAGES[initialError] ?? initialError) : null,
  );
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "เข้าสู่ระบบไม่สำเร็จ");
        setLoading(false);
        return;
      }
      window.location.href = nextPath || data.redirectTo || "/admin";
    } catch {
      setError("ไม่สามารถติดต่อเซิร์ฟเวอร์ได้");
      setLoading(false);
    }
  };

  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              เข้าสู่ระบบ GatewayMap
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              สำหรับผู้ขอรับอนุญาต, สมาคมฯ ประจำจังหวัด, กสทช. และ Admin
            </p>
          </div>
        </div>

        {/* Social Login Buttons */}
        {(googleEnabled || lineEnabled) && (
          <div className="space-y-2.5">
            {lineEnabled && (
              <a
                href={`/api/auth/line${nextQuery}`}
                className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#06C755] hover:bg-[#05b34c] text-white text-sm font-semibold transition shadow-xs"
              >
                <span>เข้าสู่ระบบด้วย LINE</span>
              </a>
            )}
            {googleEnabled && (
              <a
                href={`/api/auth/google${nextQuery}`}
                className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 text-sm font-medium transition shadow-xs"
              >
                <span>เข้าสู่ระบบด้วย Google (Gmail)</span>
              </a>
            )}
            <p className="text-[11px] text-center text-slate-400">
              เข้าสู่ระบบครั้งแรกจะได้รับสิทธิ์ Applicant (ผู้ดูแลสามารถปรับสิทธิ์เป็นสมาคมฯ / กสทช. ได้ภายหลัง)
            </p>
            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-[11px]">
                <span className="px-2 bg-white dark:bg-slate-900 text-slate-400">
                  หรือเข้าสู่ระบบด้วยอีเมล / รหัสผ่าน
                </span>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              อีเมล (เว้นว่างหากใช้รหัสผ่าน Super Admin)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com หรือเว้นว่างสำหรับ Admin"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              รหัสผ่าน
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium transition"
          >
            {loading ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
          <Link
            href="/"
            className="text-xs text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 transition"
          >
            ← กลับไปหน้าแผนที่สาธารณะ
          </Link>
        </div>
      </div>
    </div>
  );
}
