import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download, Edit3, FileCheck2, FileText, Lock, Plus, RefreshCw } from "lucide-react";
import { listApplicationsForUser } from "@/data/applications-repo";
import { getCurrentSessionUser } from "@/data/session";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { MobileHamburgerMenu } from "@/components/nav/MobileHamburgerMenu";
import { ApprovalProgressBar } from "@/components/workflow/ApprovalProgressBar";
import {
  APPLICATION_STATUS_LABELS,
  STATION_TYPE_LABELS,
  formatThaiBuddhistDate,
  type ApplicationStatus,
} from "@/domain/ar01-types";
import { evaluateLicenseExpiry } from "@/domain/license-expiry";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  submitted: "bg-amber-100 text-amber-800 border-amber-200",
  association_approved: "bg-blue-100 text-blue-800 border-blue-200",
  association_rejected: "bg-rose-100 text-rose-800 border-rose-200",
  nbtc_revision_requested: "bg-orange-100 text-orange-800 border-orange-200",
  license_issued: "bg-emerald-100 text-emerald-800 border-emerald-200",
  nbtc_rejected: "bg-rose-100 text-rose-800 border-rose-200",
};

export default async function MyApplicationsPage() {
  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/login?next=/my-applications");
  }

  const applications = listApplicationsForUser(user);

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <main className="max-w-4xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-5 space-y-4">
        {/* Unified Headerless Row: 3-line Hamburger + Title + New AR-01 */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <MobileHamburgerMenu
              currentUser={{ name: user.name, role: user.role }}
              activePath="/my-applications"
            />
            <h1 className="text-base font-bold truncate">คำขอ AR-01 ของฉัน</h1>
          </div>
          <Link
            href="/apply"
            className="h-9 inline-flex items-center gap-1 px-3 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ยื่น AR-01</span>
          </Link>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 flex items-center justify-between flex-wrap gap-2 text-xs">
          <div>
            เข้าสู่ระบบในชื่อ <strong>{user.name}</strong>{" "}
            {user.email && <span className="text-slate-500">({user.email})</span>}
          </div>
          <LogoutButton variant="link" />
        </div>

        {applications.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
            <FileText className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="text-sm font-medium">ยังไม่มีรายการคำขอ AR-01 ของคุณ</div>
            <Link
              href="/apply"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>ยื่นแบบ AR-01</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {applications.map((app) => (
              <div
                key={app.referenceCode}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-base">
                        {app.license?.stationCallsign || app.payload.applicantCallsign}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${STATUS_STYLE[app.status]}`}
                      >
                        {APPLICATION_STATUS_LABELS[app.status]}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-slate-500 mt-0.5">
                      {app.referenceCode} · จังหวัด{app.payload.stationProvince} ·{" "}
                      {STATION_TYPE_LABELS[app.payload.stationType]}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {app.status === "nbtc_revision_requested" ? (
                      <Link
                        href={`/apply?edit=${encodeURIComponent(app.referenceCode)}`}
                        className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shadow-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>แก้ไขแบบ AR-01 &amp; ส่งกลับ กสทช.</span>
                      </Link>
                    ) : (
                      <span className="h-9 inline-flex items-center gap-1 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <Lock className="w-3 h-3" />
                        <span>ดูข้อมูลเท่านั้น</span>
                      </span>
                    )}
                    <a
                      href={`/api/applications/${encodeURIComponent(app.referenceCode)}/pdf`}
                      className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF AR-01</span>
                    </a>
                    {app.license?.fileName && (
                      <a
                        href={`/api/licenses/${encodeURIComponent(app.referenceCode)}`}
                        className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>ดาวน์โหลดใบอนุญาต</span>
                      </a>
                    )}
                  </div>
                </div>

                {app.status === "nbtc_revision_requested" && (
                  <div className="rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900 p-3 text-xs text-orange-900 dark:text-orange-200 space-y-1">
                    <div className="font-bold">กสทช. ส่งกลับให้แก้ไขข้อมูล:</div>
                    <div className="whitespace-pre-wrap">{app.adminNote || "-"}</div>
                    <div className="text-[11px] text-orange-700 dark:text-orange-300 pt-0.5">
                      เมื่อแก้ไขและกดส่งกลับ คำขอจะส่งตรงไปยัง กสทช. ทันทีโดยไม่ต้องให้สมาคมฯ อนุมัติซ้ำ
                    </div>
                  </div>
                )}

                {/* Visual 5-Step Progress Tracker */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
                  <ApprovalProgressBar status={app.status} />
                </div>

                {app.license && (() => {
                  const expiry = evaluateLicenseExpiry(app.license.licenseExpireDate);
                  const isAlert =
                    expiry.state === "expired" ||
                    expiry.state === "expiring_7" ||
                    expiry.state === "expiring_30" ||
                    expiry.state === "expiring_90";
                  return (
                    <div
                      className={`rounded-xl border p-3 text-xs space-y-2.5 ${
                        expiry.state === "expired"
                          ? "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900"
                          : isAlert
                            ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900"
                            : "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900"
                      }`}
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <span className="text-slate-500">เลขที่ใบอนุญาต: </span>
                          <strong className="font-mono">
                            {app.license.licenseNumber || "-"}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">ความถี่ที่ได้รับอนุญาต: </span>
                          <strong className="font-mono">
                            {app.license.assignedFrequency || "-"}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500">วันหมดอายุ: </span>
                          <strong>
                            {formatThaiBuddhistDate(app.license.licenseExpireDate) || "-"}
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                        <span
                          className={`text-[11px] font-semibold ${
                            expiry.state === "expired"
                              ? "text-rose-700 dark:text-rose-300"
                              : isAlert
                                ? "text-amber-800 dark:text-amber-300"
                                : "text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {expiry.label || "ใบอนุญาตมีผลใช้งาน"}
                        </span>
                        <Link
                          href={`/apply?renew=${encodeURIComponent(app.referenceCode)}`}
                          className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>ยื่นต่ออายุใบอนุญาต (AR-01)</span>
                        </Link>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
