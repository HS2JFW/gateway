import type { Metadata } from "next";
import { getAllThaiProvinces } from "@/data/thai-address";
import { Ar01FormWizard } from "@/components/apply/Ar01FormWizard";

export const metadata: Metadata = {
  title: "ยื่นแบบคำขอ AR-01 — GatewayMap",
  description:
    "แบบคำขออนุญาตตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่น (แบบ AR-01 / คท.0-566/00)",
};

export default function ApplyPage() {
  const provinces = getAllThaiProvinces();
  return <Ar01FormWizard provinces={provinces} />;
}
