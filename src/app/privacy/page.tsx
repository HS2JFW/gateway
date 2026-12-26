import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getDecryptedSmtpConfig } from "@/data/config-store";
import { getCurrentSessionUser } from "@/data/session";
import { MobileHamburgerMenu } from "@/components/nav/MobileHamburgerMenu";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy Information (นโยบายความเป็นส่วนตัว) — GatewayMap",
  description:
    "นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ของระบบ GatewayMap สำหรับสถานีเชื่อมโยงโครงข่ายวิทยุสมัครเล่นประเทศไทย",
};

export default async function PrivacyPage() {
  const [sessionUser, smtp] = await Promise.all([
    getCurrentSessionUser(),
    Promise.resolve(getDecryptedSmtpConfig()),
  ]);
  const contactEmail = smtp.adminNotifyEmail || smtp.fromEmail || "";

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
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
            <h1 className="text-base sm:text-xl font-bold truncate">
              Privacy Information / นโยบายความเป็นส่วนตัว
            </h1>
          </div>
        </div>

        <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <p className="text-xs text-slate-500">
            ปรับปรุงล่าสุด: ธันวาคม 2569 · สอดคล้องตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)
          </p>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              1. ข้อมูลที่ระบบจัดเก็บ (Information We Collect)
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>ข้อมูลบัญชีผู้ใช้ (Google / LINE Login):</strong> ชื่อแสดงผล, อีเมล (หากได้รับอนุญาตจากผู้ให้บริการ), และรหัสอ้างอิงบัญชี เพื่อระบุตัวตนผู้ยื่นคำขอและกำหนดสิทธิ์การใช้งาน (ผู้ขอ, สมาคมฯ, เจ้าหน้าที่ กสทช.)
              </li>
              <li>
                <strong>ข้อมูลคำขอตั้งสถานี (แบบ AR-01):</strong> ชื่อ-นามสกุล, สัญญาณเรียกขาน, ที่อยู่, เบอร์โทรศัพท์, อีเมล, พิกัดที่ตั้งสถานี, ข้อมูลอุปกรณ์วิทยุ/สายอากาศ, ผู้ประสานงานปิดสถานี (Closedown), และลายเซ็นอิเล็กทรอนิกส์ (กรณีผู้ใช้เลือกแนบ) เพื่อจัดทำเอกสารแบบ AR-01 และส่งต่อให้สมาคมวิทยุสมัครเล่นศูนย์ควบคุมข่ายประจำจังหวัดและสำนักงาน กสทช.
              </li>
              <li>
                <strong>ข้อมูล Feedback:</strong> หัวข้อ, รายละเอียด, และข้อมูลติดต่อกลับที่ผู้ใช้กรอกด้วยความสมัครใจ
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              2. การคุ้มครองข้อมูลส่วนบุคคลบนหน้าสาธารณะ (Public Privacy &amp; PDPA)
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                หน้าแผนที่สาธารณะแสดงสถานีเป็น<strong>วงกลมพื้นที่ให้บริการโดยประมาณ</strong> (หรือขอบเขตการแพร่กระจายคลื่น) และซ่อนตัวเลขพิกัด Lat/Long รวมถึงปุ่มนำทาง Google Maps เพื่อลดความเสี่ยงการระบุที่อยู่บ้านของผู้ควบคุมสถานี
              </li>
              <li>
                หน้าตรวจสอบเอกสารย้อนกลับ (<code>/verify/...</code>) แสดงเฉพาะสถานะการพิจารณา, สัญญาณเรียกขาน, จังหวัด, ความถี่, เลขที่ใบอนุญาต และประวัติขั้นตอน (Audit Trail) โดย<strong>ไม่เปิดเผย</strong>ที่อยู่บ้าน, หมายเลขโทรศัพท์ หรืออีเมล
              </li>
              <li>
                ข้อมูลส่วนบุคคลในแบบ AR-01 และไฟล์ใบอนุญาตสามารถเข้าถึงได้เฉพาะเจ้าของคำขอ, สมาคมฯ ประจำจังหวัดที่เกี่ยวข้อง, เจ้าหน้าที่ กสทช. และผู้ดูแลระบบเท่านั้น
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              3. การใช้คุกกี้และข้อมูลในเบราว์เซอร์ (Cookies &amp; Local Storage)
            </h2>
            <p>
              ระบบใช้คุกกี้แบบ <code>HttpOnly</code> ที่จำเป็นต่อการเข้าสู่ระบบ (Session Cookie) และใช้ <code>localStorage</code> เพื่อบันทึกธีมสีที่ผู้ใช้เลือกและร่างแบบฟอร์ม AR-01 ชั่วคราวบนเครื่องของผู้ใช้เท่านั้น ไม่มีการใช้คุกกี้โฆษณาหรือติดตามพฤติกรรมข้ามเว็บไซต์
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              4. สิทธิของเจ้าของข้อมูลและการติดต่อ (Your Rights &amp; Contact)
            </h2>
            <p>
              ท่านมีสิทธิขอเข้าถึง ขอแก้ไข หรือขอลบข้อมูลส่วนบุคคลของท่านออกจากระบบได้ตลอดเวลา (ยกเว้นข้อมูลที่จำเป็นต้องเก็บรักษาตามกระบวนการพิจารณาใบอนุญาต) โดยติดต่อผู้ดูแลระบบผ่านปุ่ม{" "}
              <strong>ส่ง Feedback / แจ้งปัญหา</strong> ในเมนู <code>☰</code>
              {contactEmail ? (
                <>
                  {" "}
                  หรือทางอีเมล{" "}
                  <a
                    href={`mailto:${contactEmail}`}
                    className="font-mono text-blue-600 dark:text-blue-400 underline"
                  >
                    {contactEmail}
                  </a>
                </>
              ) : null}
            </p>
          </section>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap text-xs">
            <Link href="/" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
              ← กลับหน้าแผนที่หลัก
            </Link>
            <Link href="/terms" className="text-blue-600 dark:text-blue-400 hover:underline font-medium">
              อ่าน Terms of Service →
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}
