import { redirect } from "next/navigation";
import { listApplicationsForUser } from "@/data/applications-repo";
import { getAdminSafeConfigView } from "@/data/config-store";
import { listCoverageOverlays } from "@/data/coverage-loader";
import { listFeedbackItems } from "@/data/feedback-repo";
import { maybeTriggerDailyLicenseExpiryCheck } from "@/data/license-expiry-service";
import { getCurrentSessionUser } from "@/data/session";
import { getGatewayDataset } from "@/data/sheets-repository";
import { getAllThaiProvinces } from "@/data/thai-address";
import { listUsers } from "@/data/users-repo";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import type { GatewayDataset } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/login?next=/admin");
  }

  if (user.role === "applicant") {
    redirect("/my-applications");
  }

  // Run lightweight daily expiry reminder check in background (at most once per 24h)
  maybeTriggerDailyLicenseExpiryCheck();

  const isSuperAdmin = user.role === "admin";
  const config = getAdminSafeConfigView();
  const coverages = isSuperAdmin ? listCoverageOverlays() : [];
  const applications = listApplicationsForUser(user);
  const users = isSuperAdmin ? listUsers() : [];
  const feedbackItems = isSuperAdmin ? listFeedbackItems() : [];
  const provinces = getAllThaiProvinces();

  let dataset: GatewayDataset | null = null;
  let datasetError: string | null = null;
  if (isSuperAdmin) {
    try {
      dataset = await getGatewayDataset({ includeHiddenColumns: true });
    } catch (err) {
      datasetError =
        err instanceof Error
          ? err.message
          : "ไม่สามารถโหลดข้อมูลจาก Google Sheet ได้";
    }
  }

  return (
    <AdminDashboard
      currentUser={user}
      initialConfig={config}
      initialCoverages={coverages}
      initialApplications={applications}
      initialUsers={users}
      initialFeedback={feedbackItems}
      provinces={provinces}
      initialDataset={dataset}
      initialDatasetError={datasetError}
    />
  );
}
