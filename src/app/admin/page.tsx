import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { isAdminAuthenticated, isAdminConfigured } from "@/data/admin-auth";
import { listStationApplications } from "@/data/applications-repo";
import { getAdminSafeConfigView } from "@/data/config-store";
import { listCoverageOverlays } from "@/data/coverage-loader";
import { getGatewayDataset } from "@/data/sheets-repository";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import type { GatewayDataset } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!isAdminConfigured()) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            ระบบ Admin ถูกล็อกไว้เพื่อความปลอดภัย
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            กรุณาตั้งค่า Environment Variable{" "}
            <code className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">
              ADMIN_PASSWORD
            </code>{" "}
            บนเซิร์ฟเวอร์ (เช่น Coolify) ก่อนเข้าใช้งานหน้าผู้ดูแลระบบ
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition"
          >
            กลับหน้าแผนที่
          </Link>
        </div>
      </div>
    );
  }

  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return <AdminLoginForm />;
  }

  const config = getAdminSafeConfigView();
  const coverages = listCoverageOverlays();
  const applications = listStationApplications();

  let dataset: GatewayDataset | null = null;
  let datasetError: string | null = null;
  try {
    dataset = await getGatewayDataset({ includeHiddenColumns: true });
  } catch (err) {
    datasetError =
      err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลจาก Google Sheet ได้";
  }

  return (
    <AdminDashboard
      initialConfig={config}
      initialCoverages={coverages}
      initialApplications={applications}
      initialDataset={dataset}
      initialDatasetError={datasetError}
    />
  );
}
