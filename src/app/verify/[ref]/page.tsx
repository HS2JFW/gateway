import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  FileSearch,
  Radio,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  getApplicationEvents,
  getStationApplicationByRef,
} from "@/data/applications-repo";
import { ApprovalProgressBar } from "@/components/workflow/ApprovalProgressBar";
import { computeApplicationIntegrityHash } from "@/domain/ar01-integrity";
import {
  APPLICATION_STATUS_LABELS,
  AUDIT_ACTION_LABELS,
  STATION_TYPE_LABELS,
  formatAuditShortTimestamp,
  formatThaiBuddhistDate,
  sanitizeAuditDetailForPublic,
  type ApplicationStatus,
} from "@/domain/ar01-types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ตรวจสอบเอกสาร AR-01 — GatewayMap",
  description: "ตรวจสอบสถานะและประวัติการดำเนินการของแบบคำขอ AR-01",
};

const STATUS_BADGE: Record<ApplicationStatus, string> = {
  submitted: "bg-amber-100 text-amber-800 border-amber-200",
  association_approved: "bg-blue-100 text-blue-800 border-blue-200",
  association_rejected: "bg-rose-100 text-rose-800 border-rose-200",
  nbtc_revision_requested: "bg-orange-100 text-orange-800 border-orange-200",
  license_issued: "bg-emerald-100 text-emerald-800 border-emerald-200",
  nbtc_rejected: "bg-rose-100 text-rose-800 border-rose-200",
};

const ROLE_LABELS_PUBLIC: Record<string, string> = {
  applicant: "ผู้ขอรับอนุญาต",
  control_association: "สมาคมฯ ศูนย์ควบคุมข่าย",
  nbtc_officer: "เจ้าหน้าที่ กสทช.",
  admin: "ผู้ดูแลระบบ",
  system: "ระบบอัตโนมัติ",
};

export default async function VerifyApplicationPage(context: {
  params: Promise<{ ref: string }>;
}) {
  const { ref } = await context.params;
  const decodedRef = decodeURIComponent(ref);
  const found = getStationApplicationByRef(decodedRef);

  if (!found) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center mx-auto">
            <XCircle className="w-6 h-6" />
          </div>
          <h1 className="text-base font-bold">ไม่พบเอกสาร AR-01 ในระบบ</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            เลขที่อ้างอิง <span className="font-mono font-semibold">{decodedRef}</span>{" "}
            ไม่พบในฐานข้อมูล GatewayMap หรืออาจถูกลบออกแล้ว
          </p>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            กลับหน้าแผนที่ GatewayMap
          </Link>
        </div>
      </div>
    );
  }

  const record = found.record;
  const events = getApplicationEvents(record.referenceCode).filter(
    (ev) => !ev.action.endsWith("_skipped") && !ev.action.endsWith("_failed"),
  );
  const integrityHash = computeApplicationIntegrityHash(record);

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-6 px-3 sm:px-4">
      <div className="max-w-2xl w-full mx-auto space-y-4">
        {/* Top Verified Banner */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/70 shadow-sm p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>เอกสารมีอยู่จริงในระบบ GatewayMap</span>
                </div>
                <h1 className="text-base sm:text-lg font-bold font-mono mt-0.5">
                  {record.referenceCode}
                </h1>
              </div>
            </div>
            <span
              className={`text-xs px-3 py-1 rounded-full border font-semibold ${STATUS_BADGE[record.status]}`}
            >
              {APPLICATION_STATUS_LABELS[record.status]}
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 p-3.5">
            <ApprovalProgressBar status={record.status} />
          </div>

          {/* Non-PII Verification Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">สัญญาณเรียกขาน (Callsign)</div>
              <div className="font-mono font-bold text-sm mt-0.5">
                {record.license?.stationCallsign || record.payload.applicantCallsign}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">จังหวัดที่ตั้งสถานี</div>
              <div className="font-semibold text-sm mt-0.5">
                {record.payload.stationProvince}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">ประเภทสถานี</div>
              <div className="font-medium mt-0.5">
                {STATION_TYPE_LABELS[record.payload.stationType]}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">ความถี่ / ช่องสัญญาณ</div>
              <div className="font-mono font-semibold mt-0.5">
                {record.license?.assignedFrequency ||
                  record.payload.expectedFrequency1 ||
                  "-"}
              </div>
            </div>
            {record.association.associationName && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 sm:col-span-2">
                <div className="text-[11px] text-slate-500">
                  สมาคมวิทยุสมัครเล่นศูนย์ควบคุมข่ายที่รับรอง
                </div>
                <div className="font-semibold mt-0.5">
                  {record.association.associationName}
                  {record.association.signedDate
                    ? ` (ลงนามวันที่ ${formatThaiBuddhistDate(record.association.signedDate)})`
                    : ""}
                </div>
              </div>
            )}
            {record.license && (
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <div className="text-[11px] text-slate-500">เลขที่ใบอนุญาต</div>
                  <div className="font-mono font-bold">
                    {record.license.licenseNumber || "-"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">วันที่ออกใบอนุญาต</div>
                  <div className="font-semibold">
                    {formatThaiBuddhistDate(record.license.licensedDate) || "-"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">วันหมดอายุ</div>
                  <div className="font-semibold">
                    {formatThaiBuddhistDate(record.license.licenseExpireDate) || "-"}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap text-[11px]">
            <span className="text-slate-500 inline-flex items-center gap-1.5">
              <FileSearch className="w-3.5 h-3.5" />
              <span>Document Integrity Hash (SHA-256)</span>
            </span>
            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
              {integrityHash}
            </span>
          </div>
        </div>

        {/* Public PDPA-safe Audit Trail */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Clock className="w-4 h-4 text-blue-600" />
            <span>ประวัติการดำเนินการ (Audit Trail)</span>
          </div>

          {events.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center">
              ยังไม่มีประวัติการดำเนินการเพิ่มเติม
            </div>
          ) : (
            <div className="space-y-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {AUDIT_ACTION_LABELS[ev.action] ?? ev.action}
                    </div>
                    <div className="text-[11px] text-slate-500 break-words">
                      {ROLE_LABELS_PUBLIC[ev.actorRole] ?? ev.actorRole}
                      {ev.detail
                        ? ` · ${sanitizeAuditDetailForPublic(ev.detail)}`
                        : ""}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {formatAuditShortTimestamp(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-slate-400 pt-1">
            หมายเหตุ: เพื่อคุ้มครองข้อมูลส่วนบุคคล (PDPA) หน้าตรวจสอบย้อนกลับนี้จะไม่แสดงที่อยู่บ้าน หมายเลขโทรศัพท์ หรืออีเมลของผู้ขอรับอนุญาต
          </p>
        </div>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-600"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>กลับหน้าแผนที่สถานีเชื่อมโยง GatewayMap</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
