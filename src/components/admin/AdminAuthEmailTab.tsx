"use client";

import { useState } from "react";
import { KeyRound, Mail, Save, Send } from "lucide-react";
import type { AdminSafeConfigView } from "@/data/config-store";

interface AdminAuthEmailTabProps {
  config: AdminSafeConfigView;
  onChangeConfig: (next: AdminSafeConfigView) => void;
  onNotify: (type: "success" | "error", text: string) => void;
}

export function AdminAuthEmailTab({
  config,
  onChangeConfig,
  onNotify,
}: AdminAuthEmailTabProps) {
  const [smtpPassword, setSmtpPassword] = useState("");
  const [googleSecret, setGoogleSecret] = useState("");
  const [lineSecret, setLineSecret] = useState("");
  const [testEmailTo, setTestEmailTo] = useState("");
  const [saving, setSaving] = useState(false);
  const [testingMail, setTestingMail] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          smtp: {
            host: config.smtp.host,
            port: config.smtp.port,
            secure: config.smtp.secure,
            user: config.smtp.user,
            fromName: config.smtp.fromName,
            fromEmail: config.smtp.fromEmail,
            nbtcNotifyEmail: config.smtp.nbtcNotifyEmail,
            adminNotifyEmail: config.smtp.adminNotifyEmail,
            ...(smtpPassword.trim() ? { password: smtpPassword.trim() } : {}),
          },
          oauth: {
            publicBaseUrl: config.oauth.publicBaseUrl,
            googleClientId: config.oauth.googleClientId,
            ...(googleSecret.trim()
              ? { googleClientSecret: googleSecret.trim() }
              : {}),
            lineChannelId: config.oauth.lineChannelId,
            ...(lineSecret.trim()
              ? { lineChannelSecret: lineSecret.trim() }
              : {}),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "บันทึกการตั้งค่าไม่สำเร็จ");
        return;
      }
      onChangeConfig(data);
      setSmtpPassword("");
      setGoogleSecret("");
      setLineSecret("");
      onNotify("success", "บันทึกการตั้งค่า SMTP และ Social Login เรียบร้อยแล้ว");
    } catch {
      onNotify("error", "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!testEmailTo.trim()) {
      onNotify("error", "กรุณากรอกอีเมลปลายทางสำหรับทดสอบ");
      return;
    }
    setTestingMail(true);
    try {
      const res = await fetch("/api/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testEmailTo.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify("error", data.error ?? "ส่งอีเมลทดสอบไม่สำเร็จ");
        return;
      }
      onNotify("success", `ส่งอีเมลทดสอบไปที่ ${testEmailTo} สำเร็จ!`);
    } catch {
      onNotify("error", "ส่งอีเมลทดสอบไม่สำเร็จ");
    } finally {
      setTestingMail(false);
    }
  };

  const baseUrl = (config.oauth.publicBaseUrl || "https://gateway.myham.club").replace(
    /\/+$/,
    "",
  );
  const inputClass =
    "w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100";

  return (
    <section className="space-y-5">
      {/* SMTP Settings */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-blue-600" />
          <h2 className="text-base font-bold">ตั้งค่า SMTP Email (แจ้ง กสทช. และส่งสำเนาใบอนุญาต)</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              SMTP Host
            </label>
            <input
              type="text"
              value={config.smtp.host}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  smtp: { ...config.smtp, host: e.target.value },
                })
              }
              placeholder="smtp.gmail.com"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Port (587 = STARTTLS, 465 = SSL)
            </label>
            <input
              type="number"
              value={config.smtp.port}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  smtp: { ...config.smtp, port: Number(e.target.value) },
                })
              }
              className={`${inputClass} font-mono`}
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={config.smtp.secure}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    smtp: { ...config.smtp, secure: e.target.checked },
                  })
                }
              />
              <span>ใช้ SSL/TLS ตรง (Secure — พอร์ต 465)</span>
            </label>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              SMTP Username
            </label>
            <input
              type="text"
              value={config.smtp.user}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  smtp: { ...config.smtp, user: e.target.value },
                })
              }
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              SMTP Password / App Password{" "}
              {config.smtp.hasPassword && (
                <span className="text-emerald-600">(ตั้งค่าแล้ว)</span>
              )}
            </label>
            <input
              type="password"
              value={smtpPassword}
              onChange={(e) => setSmtpPassword(e.target.value)}
              placeholder="เว้นว่างหากไม่เปลี่ยน"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              From Email
            </label>
            <input
              type="email"
              value={config.smtp.fromEmail}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  smtp: { ...config.smtp, fromEmail: e.target.value },
                })
              }
              placeholder="noreply@myham.club"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              From Name
            </label>
            <input
              type="text"
              value={config.smtp.fromName}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  smtp: { ...config.smtp, fromName: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              อีเมลกลาง กสทช. (เสริมจากบัญชี NBTC Officer)
            </label>
            <input
              type="text"
              value={config.smtp.nbtcNotifyEmail}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  smtp: { ...config.smtp, nbtcNotifyEmail: e.target.value },
                })
              }
              placeholder="nbtc@example.go.th (คั่นด้วย , ได้)"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              อีเมล Admin สำรอง (กรณีจังหวัดยังไม่มีสมาคมฯ ผูกไว้)
            </label>
            <input
              type="text"
              value={config.smtp.adminNotifyEmail}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  smtp: { ...config.smtp, adminNotifyEmail: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
        </div>

        {/* Test Email */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 max-w-md">
          <input
            type="email"
            value={testEmailTo}
            onChange={(e) => setTestEmailTo(e.target.value)}
            placeholder="อีเมลสำหรับทดสอบส่ง..."
            className={inputClass}
          />
          <button
            type="button"
            disabled={testingMail}
            onClick={handleTestEmail}
            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{testingMail ? "กำลังส่ง..." : "Test Email"}</span>
          </button>
        </div>
      </div>

      {/* Social Login OAuth (Google & LINE) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-blue-600" />
          <h2 className="text-base font-bold">
            ตั้งค่า Social Login (Google / Gmail และ LINE Login)
          </h2>
        </div>

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">
            Public Base URL (ใช้สร้าง OAuth Callback URL และลิงก์ในอีเมล)
          </label>
          <input
            type="url"
            value={config.oauth.publicBaseUrl}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                oauth: { ...config.oauth, publicBaseUrl: e.target.value },
              })
            }
            placeholder="https://gateway.myham.club"
            className={`${inputClass} font-mono max-w-md`}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {/* Google OAuth */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="text-xs font-bold">Google (Gmail) OAuth 2.0</div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                Google Client ID
              </label>
              <input
                type="text"
                value={config.oauth.googleClientId}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    oauth: { ...config.oauth, googleClientId: e.target.value },
                  })
                }
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                Google Client Secret{" "}
                {config.oauth.hasGoogleSecret && (
                  <span className="text-emerald-600">(ตั้งค่าแล้ว)</span>
                )}
              </label>
              <input
                type="password"
                value={googleSecret}
                onChange={(e) => setGoogleSecret(e.target.value)}
                placeholder="เว้นว่างหากไม่เปลี่ยน"
                className={inputClass}
              />
            </div>
            <div className="text-[11px] text-slate-500">
              Authorized Redirect URI:{" "}
              <code className="font-mono break-all text-slate-700 dark:text-slate-300">
                {baseUrl}/api/auth/google/callback
              </code>
            </div>
          </div>

          {/* LINE Login */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="text-xs font-bold">LINE Login (OAuth 2.1)</div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                LINE Channel ID
              </label>
              <input
                type="text"
                value={config.oauth.lineChannelId}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    oauth: { ...config.oauth, lineChannelId: e.target.value },
                  })
                }
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                LINE Channel Secret{" "}
                {config.oauth.hasLineSecret && (
                  <span className="text-emerald-600">(ตั้งค่าแล้ว)</span>
                )}
              </label>
              <input
                type="password"
                value={lineSecret}
                onChange={(e) => setLineSecret(e.target.value)}
                placeholder="เว้นว่างหากไม่เปลี่ยน"
                className={inputClass}
              />
            </div>
            <div className="text-[11px] text-slate-500">
              Callback URL:{" "}
              <code className="font-mono break-all text-slate-700 dark:text-slate-300">
                {baseUrl}/api/auth/line/callback
              </code>
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า SMTP & OAuth"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
