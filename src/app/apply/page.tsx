import type { Metadata } from "next";
import { getCurrentSessionUser } from "@/data/session";
import { getAllThaiProvinces } from "@/data/thai-address";
import { Ar01FormWizard } from "@/components/apply/Ar01FormWizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ยื่นแบบคำขอ AR-01 — GatewayMap",
  description:
    "แบบคำขออนุญาตตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่น (แบบ AR-01 / คท.0-566/00)",
};

export default async function ApplyPage() {
  const [provinces, sessionUser] = await Promise.all([
    Promise.resolve(getAllThaiProvinces()),
    getCurrentSessionUser(),
  ]);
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
