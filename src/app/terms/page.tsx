import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";
import { getCurrentSessionUser } from "@/data/session";
import { MobileHamburgerMenu } from "@/components/nav/MobileHamburgerMenu";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms of Service (ข้อกำหนดการใช้งาน) — GatewayMap",
  description:
    "ข้อกำหนดและเงื่อนไขการใช้งานระบบแผนที่สถานีเชื่อมโยงโครงข่ายวิทยุสมัครเล่นและแบบคำขอ AR-01 (GatewayMap)",
};

export default async function TermsPage() {
  const sessionUser = await getCurrentSessionUser();

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <main className="max-w-3xl w-full mx-auto px-4 py-5 sm:py-8 space-y-5">
        <div className="flex items-center gap-3">
          <MobileHamburgerMenu
            currentUser={
              sessionUser
                ? { name: sessionUser.name, role: sessionUser.role }
                : null
            }
          />
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-blue-600 shrink-0" />
            <h1 className="text-base sm:text-xl font-bold truncate">
              Terms of Service / ข้อกำหนดการใช้งาน
            </h1>
          </div>
        </div>

        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <p className="text-xs text-slate-500">
            ปรับปรุงล่าสุด: ธันวาคม 2569 · สำหรับผู้ใช้งานระบบ GatewayMap Thailand
          </p>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              1. วัตถุประสงค์ของระบบ (Purpose of Service)
            </h2>
            <p>
              GatewayMap เป็นระบบแผนที่ฐานข้อมูลสถานีเชื่อมโยงโครงข่ายอื่นในกิจการวิทยุสมัครเล่นประเทศไทย และระบบอำนวยความสะดวกในการจัดทำแบบคำขอ AR-01 เพื่อส่งต่อให้สมาคมวิทยุสมัครเล่นศูนย์ควบคุมข่ายประจำจังหวัดและสำนักงาน กสทช. พิจารณาตามระเบียบที่เกี่ยวข้อง
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              2. ความรับผิดชอบของผู้ยื่นคำขอ (Applicant Responsibility)
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                ผู้ยื่นแบบคำขอ AR-01 รับรองว่าข้อมูลทุกประการที่กรอกลงในระบบเป็นความจริงและถูกต้องตรงตามใบอนุญาตพนักงานวิทยุสมัครเล่นและคุณสมบัติอุปกรณ์ที่ติดตั้งจริง
              </li>
              <li>
                เมื่อคำขอถูกส่งต่อให้สมาคมฯ หรือ กสทช. แล้ว ระบบจะล็อกเอกสารเป็นแบบดูข้อมูลเท่านั้นเพื่อคงความถูกต้องของประวัติการพิจารณา (Audit Trail)
              </li>
              <li>
                การอนุมัติใบอนุญาตตั้งสถานีและจัดสรรสัญญาณเรียกขานขึ้นอยู่กับดุลยพินิจของสมาคมฯ ควบคุมข่ายและสำนักงาน กสทช. เท่านั้น
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              3. ข้อจำกัดของการคำนวณคลื่นและความถี่ (RF Estimation Disclaimer)
            </h2>
            <p>
              ผลการคาดการณ์การแพร่กระจายคลื่น (Propagation Estimate) และการประเมินความถี่ที่เหมาะสม (Frequency Coordination) เป็นการคำนวณทางคณิตศาสตร์เบื้องต้นจากแบบจำลอง Okumura-Hata และข้อมูลภูมิประเทศ SRTM เพื่อช่วยประกอบการวางแผนเท่านั้น มิใช่ผลรับรองทางกฎหมายหรือการรับประกันว่าจะไม่เกิดการรบกวนในสภาพแวดล้อมจริง
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              4. การใช้งานที่ต้องห้าม (Acceptable Use)
            </h2>
            <p>
              ห้ามใช้โปรแกรมอัตโนมัติ (Bot / Scraper) ดูดข้อมูลฐานข้อมูลสถานี, ห้ามส่งคำขอหรือ Feedback อันเป็นเท็จ/สแปม, และห้ามนำข้อมูลในระบบไปใช้ในทางที่ละเมิดความเป็นส่วนตัวของนักวิทยุสมัครเล่นหรือขัดต่อกฎหมายว่าด้วยวิทยุคมนาคมและ พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล
            </p>
          </section>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap text-xs">
            <Link href="/" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
              ← กลับหน้าแผนที่หลัก
            </Link>
            <Link href="/privacy" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
              อ่าน Privacy Information →
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}
