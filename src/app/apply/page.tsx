import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import {
  getStationApplicationByRef,
  isApplicationOwnedByUser,
} from "@/data/applications-repo";
import { getCurrentSessionUser } from "@/data/session";
import { getAllThaiProvinces } from "@/data/thai-address";
import { canApplicantEditApplication } from "@/domain/ar01-types";
import { Ar01FormWizard } from "@/components/apply/Ar01FormWizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ยื่นแบบคำขอ AR-01 — GatewayMap",
  description:
    "แบบคำขออนุญาตตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่น (แบบ AR-01 / คท.0-566/00)",
};

export default async function ApplyPage(props: {
  searchParams: Promise<{ edit?: string; renew?: string }>;
}) {
  const [provinces, sessionUser, searchParams] = await Promise.all([
    Promise.resolve(getAllThaiProvinces()),
    getCurrentSessionUser(),
    props.searchParams,
  ]);

  const editRef = searchParams?.edit?.trim() || "";
  const renewRef = searchParams?.renew?.trim() || "";

  if (renewRef) {
    if (!sessionUser) {
      redirect(`/login?next=${encodeURIComponent(`/apply?renew=${renewRef}`)}`);
    }
    const found = getStationApplicationByRef(renewRef);
    const canRenew =
      found &&
      (sessionUser.role === "admin" ||
        isApplicationOwnedByUser(sessionUser, found.record)) &&
      found.record.status === "license_issued";

    if (canRenew) {
      const todayIso = new Date().toISOString().slice(0, 10);
      return (
        <Ar01FormWizard
          provinces={provinces}
          initialUser={{
            name: sessionUser.name,
            email: sessionUser.email,
            callsign: sessionUser.callsign,
            role: sessionUser.role,
          }}
          renewFrom={{
            referenceCode: found.record.referenceCode,
            stationCallsign:
              found.record.license?.stationCallsign ||
              found.record.payload.applicantCallsign,
            licenseNumber: found.record.license?.licenseNumber || "",
            expireDate: found.record.license?.licenseExpireDate || "",
            payload: {
              ...found.record.payload,
              reason: "renewal",
              expectedFrequency1:
                found.record.license?.assignedFrequency ||
                found.record.payload.expectedFrequency1,
              submittedDateIso: todayIso,
            },
          }}
        />
      );
    }
  }

  if (editRef) {
    if (!sessionUser) {
      redirect(`/login?next=${encodeURIComponent(`/apply?edit=${editRef}`)}`);
    }
    const found = getStationApplicationByRef(editRef);
    const canEdit =
      found &&
      isApplicationOwnedByUser(sessionUser, found.record) &&
      canApplicantEditApplication(found.record.status);

    if (!canEdit) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              ไม่สามารถแก้ไขแบบคำขอ AR-01 รายการนี้ได้
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              แบบคำขอที่ส่งให้สมาคมฯ หรือ กสทช. แล้วจะถูกล็อกเป็นแบบดูข้อมูลเท่านั้น จะแก้ไขได้เฉพาะกรณีที่เจ้าหน้าที่ กสทช. ส่งกลับให้แก้ไข
            </p>
            <Link
              href="/my-applications"
              className="inline-flex h-10 items-center justify-center px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              กลับไปหน้าคำขอของฉัน
            </Link>
          </div>
        </div>
      );
    }

    return (
      <Ar01FormWizard
        provinces={provinces}
        initialUser={{
          name: sessionUser.name,
          email: sessionUser.email,
          callsign: sessionUser.callsign,
          role: sessionUser.role,
        }}
        editApplication={{
          referenceCode: found.record.referenceCode,
          payload: found.record.payload,
          revisionNote: found.record.adminNote,
        }}
      />
    );
  }

  return (
    <Ar01FormWizard
      provinces={provinces}
      initialUser={
        sessionUser
          ? {
              name: sessionUser.name,
              email: sessionUser.email,
              callsign: sessionUser.callsign,
              role: sessionUser.role,
            }
          : null
      }
    />
  );
}
