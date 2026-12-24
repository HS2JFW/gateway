import { Check, X } from "lucide-react";
import type { ApplicationStatus } from "@/domain/ar01-types";

interface ApprovalProgressBarProps {
  status: ApplicationStatus;
  compact?: boolean;
}

const STEPS = [
  { key: "submitted", label: "ยื่นแบบ AR-01" },
  { key: "association", label: "สมาคมฯ อนุมัติ" },
  { key: "nbtc_notified", label: "แจ้ง กสทช." },
  { key: "license_issued", label: "ออกใบอนุญาต" },
  { key: "distributed", label: "ส่งสำเนาอีเมล" },
];

export function ApprovalProgressBar({
  status,
  compact = false,
}: ApprovalProgressBarProps) {
  let completedUpTo = 0; // 0-indexed completed step
  let rejectedAt: number | null = null;
  let revisionAt: number | null = null;

  switch (status) {
    case "submitted":
      completedUpTo = 0; // step 0 done, waiting on step 1
      break;
    case "association_rejected":
      completedUpTo = 0;
      rejectedAt = 1;
      break;
    case "association_approved":
      completedUpTo = 2; // steps 0, 1, 2 done; waiting on step 3 (NBTC license)
      break;
    case "nbtc_revision_requested":
      completedUpTo = 2; // steps 0, 1, 2 stay approved; NBTC returned to applicant for revision
      revisionAt = 3;
      break;
    case "nbtc_rejected":
      completedUpTo = 2;
      rejectedAt = 3;
      break;
    case "license_issued":
      completedUpTo = 4; // all 5 done!
      break;
  }

  return (
    <div className="w-full max-w-full overflow-hidden" aria-label="ความคืบหน้าการอนุมัติ 5 ขั้นตอน">
      <div className="grid grid-cols-5 gap-1">
        {STEPS.map((step, idx) => {
          const isDone = idx <= completedUpTo;
          const isRejected = rejectedAt === idx;
          const isRevision = revisionAt === idx;
          const isCurrent =
            rejectedAt === null &&
            revisionAt === null &&
            status !== "license_issued" &&
            idx === completedUpTo + 1;

          return (
            <div key={step.key} className="min-w-0 flex flex-col items-center relative">
              {/* Connecting line */}
              {idx > 0 && (
                <div
                  className={`absolute top-3 -left-1/2 w-full h-0.5 z-0 ${
                    isDone
                      ? "bg-emerald-500"
                      : isRejected
                        ? "bg-rose-400"
                        : isRevision
                          ? "bg-amber-400"
                          : "bg-slate-200 dark:bg-slate-700"
                  }`}
                />
              )}

              {/* Circle */}
              <div
                className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold border-2 transition shrink-0 ${
                  isRejected
                    ? "bg-rose-600 border-rose-600 text-white"
                    : isRevision
                      ? "bg-amber-500 border-amber-500 text-white ring-4 ring-amber-100 dark:ring-amber-950"
                      : isDone
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : isCurrent
                          ? "bg-white dark:bg-slate-900 border-blue-600 text-blue-600 ring-4 ring-blue-100 dark:ring-blue-950"
                          : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-400"
                }`}
              >
                {isRejected ? (
                  <X className="w-3.5 h-3.5" />
                ) : isRevision ? (
                  "!"
                ) : isDone ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  idx + 1
                )}
              </div>

              {/* Label */}
              <span
                className={`mt-1.5 text-center leading-tight break-words w-full px-0.5 ${
                  compact ? "text-[9px] sm:text-[10px]" : "text-[10px] sm:text-[11px]"
                } ${
                  isRejected
                    ? "text-rose-600 dark:text-rose-400 font-semibold"
                    : isRevision
                      ? "text-amber-700 dark:text-amber-300 font-semibold"
                      : isCurrent
                        ? "text-blue-700 dark:text-blue-300 font-semibold"
                        : isDone
                          ? "text-slate-700 dark:text-slate-200 font-medium"
                          : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {isRevision ? "รอผู้ขอแก้ไข" : step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
