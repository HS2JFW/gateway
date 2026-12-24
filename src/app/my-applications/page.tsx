import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download, FileCheck2, FileText, Plus } from "lucide-react";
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

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  submitted: "bg-amber-100 text-amber-800 border-amber-200",
  association_approved: "bg-blue-100 text-blue-800 border-blue-200",
  association_rejected: "bg-rose-100 text-rose-800 border-rose-200",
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
      {/* Desktop Top Bar ONLY (hidden on mobile < md) */}
      <header className="hidden md:flex bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 h-14 items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>แผนที่</span>
          </Link>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <h1 className="text-sm sm:text-base font-bold">คำขอ AR-01 ของฉัน</h1>
        </div>

        <div className="flex items-center gap-2">
          {user.role !== "applicant" && (
            <Link
              href="/admin"
              className="h-8 inline-flex items-center px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              เข้าสู่หน้าเจ้าหน้าที่ ({user.role})
            </Link>
          )}
          <Link
            href="/apply"
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ยื่นแบบ AR-01 ใหม่</span>
          </Link>
          <LogoutButton />
        </div>
      </header>

      <main className="max-w-4xl w-full mx-auto px-3 sm:px-4 py-4 md:py-6 space-y-4">
        {/* Mobile Headerless Row: 3-line Hamburger + Title + New AR-01 */}
        <div className="md:hidden flex items-center justify-between gap-2 min-w-0">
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

                {/* Visual 5-Step Progress Tracker */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
                  <ApprovalProgressBar status={app.status} />
                </div>

                {app.license && (
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 text-xs grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
