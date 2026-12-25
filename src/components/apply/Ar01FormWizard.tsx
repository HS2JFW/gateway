"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  LocateFixed,
  PenTool,
  Radio,
  RotateCcw,
  Send,
  Upload,
} from "lucide-react";
import {
  AR01_ANALOG_FREQUENCIES,
  AR01_DIGITAL_FREQUENCIES,
} from "@/domain/ar01-frequencies";
import {
  APPLICATION_REASON_LABELS,
  STATION_TYPE_LABELS,
  type AntennaPatternOption,
  type ApplicationReasonOption,
  type Ar01FormPayload,
  type ClosedownMinutesOption,
  type FrequencyBandOption,
  type StationTypeOption,
} from "@/domain/ar01-types";
import { latLngToMaidenhead } from "@/domain/maidenhead";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { MobileHamburgerMenu } from "@/components/nav/MobileHamburgerMenu";
import { FrequencyCoordinationCard } from "@/components/rf/FrequencyCoordinationCard";
import { PropagationPreviewCard } from "@/components/rf/PropagationPreviewCard";
import { SignaturePadModal } from "@/components/workflow/SignaturePadModal";
import { FEEDLINE_PRESETS } from "@/domain/rf-propagation";
import { LocationPickerMap } from "./LocationPickerMap";
import { ThaiAddressFields } from "./ThaiAddressFields";

const DRAFT_STORAGE_KEY = "gatewaymap-ar01-draft-v1";

const DTMF_TEMPLATE = `กด DTMF 0 เพื่อขอทราบสัญญาณเรียกขานและข้อมูลของสถานี
กด DTMF ตามด้วยหมายเลขของสถานีปลายทาง เป็นการเชื่อมต่อกับสถานีอื่น
กด DTMF # เพื่อถอนการเชื่อมต่อกับสถานีอื่น`;

function createEmptyForm(): Ar01FormPayload {
  return {
    locationConsent: "agree",
    applicantName: "",
    applicantCallsign: "",
    applicantAddress: {
      addressLine: "",
      subdistrict: "",
      district: "",
      province: "",
      postalCode: "",
    },
    homePhone: "",
    mobilePhone: "",
    email: "",
    stationProvince: "",
    stationType: "echolink",
    reason: "new",
    frequencyBands: ["2m_144mhz"],
    expectedFrequency1: "",
    expectedFrequency2: "",
    latitude: "",
    longitude: "",
    gridLocator: "",
    sameAddressAsApplicant: true,
    stationAddress: {
      addressLine: "",
      subdistrict: "",
      district: "",
      province: "",
      postalCode: "",
    },
    sameTxRxTransceiver: true,
    txBrand: "",
    txModel: "",
    txPowerWatts: "",
    rxBrand: "",
    rxModel: "",
    supportsFmNarrow: "yes",
    supportsCtcss: "yes",
    dtmfSupport: "hardware",
    sameTxRxAntenna: true,
    txAntenna: {
      pattern: "omni",
      description: "",
      azimuthDeg: "0",
      gainDbd: "",
      heightMeters: "",
      feedlineType: "",
      feedlineLength: "",
    },
    rxAntenna: {
      pattern: "omni",
      description: "",
      azimuthDeg: "0",
      gainDbd: "",
      heightMeters: "",
      feedlineType: "",
      feedlineLength: "",
    },
    coordinator1: {
      responseMinutes: 10,
      fullName: "",
      callsign: "",
      mobilePhone: "",
    },
    coordinator2: {
      responseMinutes: null,
      fullName: "",
      callsign: "",
      mobilePhone: "",
    },
    dtmfInstructions: DTMF_TEMPLATE,
    submittedDateIso: new Date().toISOString().slice(0, 10),
  };
}

const STEPS = [
  { id: 1, label: "ขั้นที่ 1", title: "ผู้ขอ & ความยินยอม" },
  { id: 2, label: "ขั้นที่ 2", title: "พิกัด & เลือกความถี่" },
  { id: 3, label: "ขั้นที่ 3", title: "อุปกรณ์ & แผนที่ RF" },
  { id: 4, label: "ขั้นที่ 4", title: "Closedown & DTMF" },
  { id: 5, label: "ขั้นที่ 5", title: "ตรวจสอบ & ยื่นคำขอ" },
];

interface Ar01FormWizardProps {
  provinces: string[];
  initialUser?: {
    name: string;
    email: string;
    callsign: string;
    role: string;
  } | null;
  editApplication?: {
    referenceCode: string;
    payload: Ar01FormPayload;
    revisionNote: string;
  } | null;
  renewFrom?: {
    referenceCode: string;
    stationCallsign: string;
    licenseNumber: string;
    expireDate: string;
    payload: Ar01FormPayload;
  } | null;
}

export function Ar01FormWizard({
  provinces,
  initialUser,
  editApplication,
  renewFrom,
}: Ar01FormWizardProps) {
  const isRevisionMode = Boolean(editApplication);
  const isRenewalMode = Boolean(renewFrom);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<Ar01FormPayload>(() =>
    editApplication
      ? editApplication.payload
      : renewFrom
        ? renewFrom.payload
        : createEmptyForm(),
  );
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    referenceCode: string;
    pdfUrl: string;
    createdAt: string;
  } | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [detectingProvince, setDetectingProvince] = useState(false);
  const [detectedHint, setDetectedHint] = useState<string | null>(null);

  // Restore draft from localStorage (skip when editing or renewing from an existing application)
  useEffect(() => {
    if (isRevisionMode || isRenewalMode) {
      setHydrated(true);
      return;
    }
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Ar01FormPayload>;
        setForm((prev) => ({
          ...prev,
          ...parsed,
          applicantName: parsed.applicantName || initialUser?.name || prev.applicantName,
          email: parsed.email || initialUser?.email || prev.email,
          applicantCallsign:
            parsed.applicantCallsign || initialUser?.callsign || prev.applicantCallsign,
        }));
      } else if (initialUser) {
        setForm((prev) => ({
          ...prev,
          applicantName: initialUser.name || prev.applicantName,
          email: initialUser.email || prev.email,
          applicantCallsign: initialUser.callsign || prev.applicantCallsign,
        }));
      }
    } catch {
      // ignore corrupted draft
    } finally {
      setHydrated(true);
    }
  }, []);

  // Auto-save draft (only for brand-new applications; exclude large signature data URL)
  useEffect(() => {
    if (!hydrated || receipt || isRevisionMode) return;
    try {
      const { applicantSignatureDataUrl: _ignored, ...draftWithoutSig } = form;
      void _ignored;
      window.localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify(draftWithoutSig),
      );
    } catch {
      // ignore quota error
    }
  }, [form, hydrated, receipt, isRevisionMode]);

  const handleApplicantSignatureFile = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      setError("ไฟล์ลายเซ็นผู้ขอต้องมีขนาดไม่เกิน 2 MB");
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setError(null);
        setForm((prev) => ({
          ...prev,
          applicantSignatureDataUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickCoords = (lat: number, lng: number) => {
    const grid = latLngToMaidenhead(lat, lng) ?? "";
    setForm((prev) => ({
      ...prev,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
      gridLocator: grid || prev.gridLocator,
    }));

    // Auto-detect Thai province & station address from pinned coordinates
    if (isRevisionMode) return;
    setDetectingProvince(true);
    setDetectedHint(null);
    fetch(
      `/api/reverse-geocode?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(lng.toFixed(6))}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            province?: string;
            district?: string;
            subdistrict?: string;
            postalCode?: string;
          } | null,
        ) => {
          if (!data?.ok || !data.province) return;
          setDetectedHint(`ตรวจพบจากหมุด: จ.${data.province}`);
          setForm((prev) => ({
            ...prev,
            stationProvince: data.province || prev.stationProvince,
            ...(!prev.sameAddressAsApplicant
              ? {
                  stationAddress: {
                    ...prev.stationAddress,
                    postalCode:
                      prev.stationAddress.postalCode || data.postalCode || "",
                    province:
                      prev.stationAddress.province || data.province || "",
                    district:
                      prev.stationAddress.district || data.district || "",
                    subdistrict:
                      prev.stationAddress.subdistrict || data.subdistrict || "",
                  },
                }
              : {}),
          }));
        },
      )
      .catch(() => {})
      .finally(() => setDetectingProvince(false));
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      handlePickCoords(pos.coords.latitude, pos.coords.longitude);
    });
  };

  const toggleBand = (band: FrequencyBandOption) => {
    setForm((prev) => {
      const exists = prev.frequencyBands.includes(band);
      const next = exists
        ? prev.frequencyBands.filter((b) => b !== band)
        : [...prev.frequencyBands, band];
      return { ...prev, frequencyBands: next };
    });
  };

  const handleResetDraft = () => {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    setForm(createEmptyForm());
    setStep(1);
    setError(null);
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = editApplication
        ? `/api/applications/${encodeURIComponent(editApplication.referenceCode)}`
        : "/api/applications";
      const res = await fetch(endpoint, {
        method: editApplication ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, website: honeypot }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "ไม่สามารถบันทึกคำขอได้ กรุณาตรวจสอบข้อมูล");
        setSubmitting(false);
        return;
      }
      if (!editApplication) {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      }
      setReceipt({
        referenceCode: data.referenceCode,
        pdfUrl: data.pdfUrl,
        createdAt: data.createdAt,
      });
    } catch {
      setError("ไม่สามารถติดต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full h-11 sm:h-10 px-3 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass =
    "block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1";

  const parsedLat = Number(form.latitude);
  const parsedLng = Number(form.longitude);
  const validLat =
    form.latitude.trim() !== "" && Number.isFinite(parsedLat) ? parsedLat : null;
  const validLng =
    form.longitude.trim() !== "" && Number.isFinite(parsedLng) ? parsedLng : null;

  // Success Receipt Screen
  if (receipt) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {isRevisionMode
                ? "ส่งแบบคำขอ AR-01 ฉบับแก้ไขกลับไปยัง กสทช. เรียบร้อยแล้ว"
                : "บันทึกแบบคำขอ AR-01 เรียบร้อยแล้ว"}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isRevisionMode
                ? "คำขอถูกส่งตรงไปยังเจ้าหน้าที่ กสทช. พร้อมคงการอนุมัติจากสมาคมฯ เดิมไว้ (ไม่ต้องให้สมาคมฯ อนุมัติซ้ำ)"
                : "ข้อมูลถูกบันทึกลงฐานข้อมูลของระบบแล้ว สามารถดาวน์โหลดไฟล์ PDF เพื่อพิมพ์ลงนามและยื่นต่อสมาคมฯ / กสทช. ได้ทันที"}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              เลขที่อ้างอิงคำขอ (Reference Code)
            </div>
            <div className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400">
              {receipt.referenceCode}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <a
              href={receipt.pdfUrl}
              className="flex-1 h-11 inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              <span>ดาวน์โหลดแบบฟอร์ม AR-01 (PDF)</span>
            </a>
            <Link
              href="/"
              className="h-11 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              กลับหน้าแผนที่
            </Link>
          </div>

          <p className="text-[11px] text-slate-400">
            หมายเหตุ: เพื่อคุ้มครองข้อมูลส่วนบุคคล (PDPA) กรุณาดาวน์โหลดไฟล์ PDF เก็บไว้ทันทีก่อนปิดหน้านี้
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24 sm:pb-12">
      <div className="max-w-3xl w-full mx-auto px-3 sm:px-4 pt-3 sm:pt-5 space-y-4 sm:space-y-5">
        {/* Unified Headerless Row: 3-line Hamburger + Compact Title + Reset */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <MobileHamburgerMenu
              currentUser={initialUser}
              activePath="/apply"
            />
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">
                {editApplication
                  ? `แก้ไขแบบ AR-01 (${editApplication.referenceCode})`
                  : renewFrom
                    ? `ยื่นต่ออายุใบอนุญาต (${renewFrom.stationCallsign})`
                    : "ยื่นแบบ AR-01"}
              </div>
              <div className="text-[11px] text-blue-600 dark:text-blue-400 font-medium truncate">
                ขั้นที่ {step}/{STEPS.length} · {STEPS[step - 1]?.title}
              </div>
            </div>
          </div>
          {!isRevisionMode && (
            <button
              type="button"
              onClick={handleResetDraft}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-600 shrink-0"
              title="ล้างข้อมูลร่าง"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ล้างร่าง</span>
            </button>
          )}
        </div>

        {renewFrom && (
          <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 p-4 text-xs text-blue-900 dark:text-blue-200 space-y-1">
            <div className="font-bold">
              โหมดยื่นต่ออายุใบอนุญาตสถานี {renewFrom.stationCallsign} (ดึงข้อมูลจาก {renewFrom.referenceCode})
            </div>
            <div className="text-[11px] text-blue-700 dark:text-blue-300">
              ระบบดึงข้อมูลเดิมทั้งหมดและเลือกเหตุผล &ldquo;ขออนุญาต กรณีใบอนุญาตเดิมหมดอายุ&rdquo; ให้อัตโนมัติแล้ว กรุณาตรวจสอบข้อมูลและกดส่งคำขอใหม่
            </div>
          </div>
        )}

        {editApplication && (
          <div className="rounded-2xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900 p-4 text-xs text-orange-900 dark:text-orange-200 space-y-1">
            <div className="font-bold">
              โหมดแก้ไขคำขอตามคำแนะนำของ กสทช. ({editApplication.referenceCode})
            </div>
            <div className="whitespace-pre-wrap">
              <strong>รายละเอียดที่ต้องแก้ไข:</strong>{" "}
              {editApplication.revisionNote || "-"}
            </div>
            <div className="text-[11px] text-orange-700 dark:text-orange-300">
              เมื่อแก้ไขและกดส่ง ระบบจะส่งตรงกลับไปยัง กสทช. ทันทีโดยคงการอนุมัติของสมาคมฯ เดิมไว้ (ล็อกจังหวัดที่ตั้งสถานี)
            </div>
          </div>
        )}

        {/* Optional User Session Banner */}
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap text-xs">
          {initialUser ? (
            <>
              <span>
                เข้าสู่ระบบในชื่อ <strong>{initialUser.name}</strong>{" "}
                {initialUser.email && (
                  <span className="text-slate-500">({initialUser.email})</span>
                )}
              </span>
              <div className="flex items-center gap-3">
                <Link
                  href="/my-applications"
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  ดูสถานะคำขอของฉัน →
                </Link>
                <LogoutButton variant="link" />
              </div>
            </>
          ) : (
            <>
              <span className="text-slate-600 dark:text-slate-300">
                ต้องการติดตามสถานะอนุมัติและดาวน์โหลดสำเนาใบอนุญาตในระบบ?
              </span>
              <Link
                href="/login?next=/apply"
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                เข้าสู่ระบบด้วย LINE / Google (ไม่บังคับ) →
              </Link>
            </>
          )}
        </div>

        {/* Mobile Progress Header (< sm) */}
        <div className="sm:hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                ขั้นตอนที่ {step} จาก {STEPS.length}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {STEPS[step - 1]?.title}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {STEPS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  aria-label={s.title}
                  className={`h-2.5 rounded-full transition-all ${
                    step === s.id
                      ? "w-6 bg-blue-600"
                      : step > s.id
                        ? "w-2.5 bg-emerald-500"
                        : "w-2.5 bg-slate-200 dark:bg-slate-700"
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-300"
              style={{ width: `${(step / STEPS.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Desktop 5-Step Progress Stepper (sm+) */}
        <nav aria-label="ขั้นตอนการกรอก AR-01" className="hidden sm:grid sm:grid-cols-5 gap-1.5">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`rounded-xl px-2.5 py-2 text-left border transition ${
                step === s.id
                  ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                  : step > s.id
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
              }`}
            >
              <div className="text-[10px] font-semibold opacity-80">{s.label}</div>
              <div className="text-[11px] font-medium truncate">{s.title}</div>
            </button>
          ))}
        </nav>

        {/* Honeypot (hidden from humans) */}
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
          className="hidden"
          aria-hidden="true"
        />

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Form Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-6">
          {/* STEP 1: Section 1 & 2 */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  ส่วนที่ ๑ การเก็บรักษาข้อมูล
                </h2>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                  <p>
                    ข้อมูลในแบบฟอร์ม AR-01 (คท.0-566/00) จะใช้ประกอบการพิจารณาอนุญาตโดยสำนักงาน กสทช. และสมาคมวิทยุสมัครเล่นควบคุมข่าย โดยข้อมูลสาธารณะที่แสดงบนเว็บไซต์ ได้แก่ สัญญาณเรียกขานสถานี, ความถี่, วิธีการใช้งาน และสัญญาณเรียกขานผู้รับใบอนุญาต
                  </p>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">
                    ความประสงค์เกี่ยวกับการแสดงตำแหน่งที่แท้จริงของที่ตั้งสถานี:
                  </p>
                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium">
                      <input
                        type="radio"
                        name="locationConsent"
                        checked={form.locationConsent === "agree"}
                        onChange={() =>
                          setForm({ ...form, locationConsent: "agree" })
                        }
                      />
                      <span>เห็นด้วย (แสดงตำแหน่งที่แท้จริง)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium">
                      <input
                        type="radio"
                        name="locationConsent"
                        checked={form.locationConsent === "disagree"}
                        onChange={() =>
                          setForm({ ...form, locationConsent: "disagree" })
                        }
                      />
                      <span>ไม่เห็นด้วย / ปกปิด</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold">ส่วนที่ ๒ ข้อมูลผู้ขอรับอนุญาต</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>ชื่อ - นามสกุล *</label>
                    <input
                      type="text"
                      value={form.applicantName}
                      onChange={(e) =>
                        setForm({ ...form, applicantName: e.target.value })
                      }
                      placeholder="นาย/นาง/นางสาว ..."
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>สัญญาณเรียกขาน (Call sign) *</label>
                    <input
                      type="text"
                      value={form.applicantCallsign}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          applicantCallsign: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="เช่น HS2JFW, E25BA"
                      className={`${inputClass} font-mono uppercase`}
                    />
                  </div>
                  <ThaiAddressFields
                    value={form.applicantAddress}
                    onChange={(nextAddr) =>
                      setForm({ ...form, applicantAddress: nextAddr })
                    }
                  />
                  <div>
                    <label className={labelClass}>โทรศัพท์เคลื่อนที่ *</label>
                    <input
                      type="tel"
                      value={form.mobilePhone}
                      onChange={(e) =>
                        setForm({ ...form, mobilePhone: e.target.value })
                      }
                      placeholder="08X-XXXXXXX"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>โทรศัพท์บ้าน</label>
                    <input
                      type="tel"
                      value={form.homePhone}
                      onChange={(e) =>
                        setForm({ ...form, homePhone: e.target.value })
                      }
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      E-mail * (ใช้สำหรับรับสำเนาใบอนุญาตจาก กสทช.)
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      placeholder="callsign@example.com"
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Location Pin (Section 4) + Service & Frequency Coordination (Section 3) */}
          {step === 2 && (
            <div className="space-y-6">
              {/* Location Pin FIRST so Frequency Coordination works immediately! */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h2 className="text-base font-bold">
                      ๑. ปักหมุดตำแหน่งที่ตั้งสถานี (ส่วนที่ ๔)
                    </h2>
                    <p className="text-xs text-slate-500">
                      ปักหมุดก่อนเพื่อให้ระบบแนะนำช่องความถี่ที่ไม่รบกวนสถานีเดิมด้านล่าง
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseGps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    <LocateFixed className="w-3.5 h-3.5 text-blue-600" />
                    <span>ใช้พิกัด GPS ปัจจุบัน</span>
                  </button>
                </div>

                <LocationPickerMap
                  latitude={validLat}
                  longitude={validLng}
                  onPick={handlePickCoords}
                />

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className={labelClass}>จังหวัดที่ตั้งสถานี *</label>
                    <select
                      value={form.stationProvince}
                      disabled={isRevisionMode}
                      onChange={(e) =>
                        setForm({ ...form, stationProvince: e.target.value })
                      }
                      className={`${inputClass} disabled:opacity-60 disabled:bg-slate-100 dark:disabled:bg-slate-800`}
                    >
                      <option value="">-- เลือกจังหวัด --</option>
                      {provinces.map((prov) => (
                        <option key={prov} value={prov}>
                          {prov}
                        </option>
                      ))}
                    </select>
                    {isRevisionMode ? (
                      <div className="mt-1 text-[10px] text-slate-500">
                        ล็อกจังหวัดตามที่สมาคมฯ รับรองไว้แล้ว
                      </div>
                    ) : detectingProvince ? (
                      <div className="mt-1 text-[10px] text-blue-600 dark:text-blue-400">
                        กำลังตรวจหาจังหวัดจากพิกัดหมุด...
                      </div>
                    ) : detectedHint ? (
                      <div className="mt-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                        {detectedHint}
                      </div>
                    ) : null}
                  </div>
                  <div>
                    <label className={labelClass}>Latitude (WGS84) *</label>
                    <input
                      type="text"
                      value={form.latitude}
                      onChange={(e) => {
                        const latStr = e.target.value;
                        const nLat = Number(latStr);
                        const nLng = Number(form.longitude);
                        const grid =
                          latStr.trim() &&
                          form.longitude.trim() &&
                          Number.isFinite(nLat) &&
                          Number.isFinite(nLng)
                            ? latLngToMaidenhead(nLat, nLng)
                            : null;
                        setForm({
                          ...form,
                          latitude: latStr,
                          ...(grid ? { gridLocator: grid } : {}),
                        });
                      }}
                      placeholder="13.756300"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Longitude (WGS84) *</label>
                    <input
                      type="text"
                      value={form.longitude}
                      onChange={(e) => {
                        const lngStr = e.target.value;
                        const nLat = Number(form.latitude);
                        const nLng = Number(lngStr);
                        const grid =
                          form.latitude.trim() &&
                          lngStr.trim() &&
                          Number.isFinite(nLat) &&
                          Number.isFinite(nLng)
                            ? latLngToMaidenhead(nLat, nLng)
                            : null;
                        setForm({
                          ...form,
                          longitude: lngStr,
                          ...(grid ? { gridLocator: grid } : {}),
                        });
                      }}
                      placeholder="100.501800"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Grid Locator (6 หลัก)</label>
                    <input
                      type="text"
                      value={form.gridLocator}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          gridLocator: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="OK03GS"
                      className={`${inputClass} font-mono uppercase`}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.sameAddressAsApplicant}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          sameAddressAsApplicant: e.target.checked,
                        })
                      }
                    />
                    <span>สถานที่ตั้งสถานีเป็นที่เดียวกับที่อยู่ของผู้ขอรับอนุญาต</span>
                  </label>

                  {!form.sameAddressAsApplicant && (
                    <div className="pt-2">
                      <ThaiAddressFields
                        value={form.stationAddress}
                        onChange={(nextAddr) =>
                          setForm({ ...form, stationAddress: nextAddr })
                        }
                        addressLabel="ที่อยู่สถานที่ตั้งสถานี (บ้านเลขที่ หมู่ ซอย ถนน)"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Service Type & Frequency Selection (Section 3) */}
              <div className="space-y-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold">
                  ๒. ประเภทสถานี เหตุผล และเลือกความถี่ (ส่วนที่ ๓)
                </h2>

                <div>
                  <label className={labelClass}>ประเภทของสถานี *</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                    {(
                      Object.entries(STATION_TYPE_LABELS) as [
                        StationTypeOption,
                        string,
                      ][]
                    ).map(([val, label]) => (
                      <label
                        key={val}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs sm:text-sm transition ${
                          form.stationType === val
                            ? "bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-700 font-medium"
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <input
                          type="radio"
                          name="stationType"
                          checked={form.stationType === val}
                          onChange={() => setForm({ ...form, stationType: val })}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>เหตุผลที่ขอรับอนุญาต *</label>
                    <select
                      value={form.reason}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          reason: e.target.value as ApplicationReasonOption,
                        })
                      }
                      className={inputClass}
                    >
                      {(
                        Object.entries(APPLICATION_REASON_LABELS) as [
                          ApplicationReasonOption,
                          string,
                        ][]
                      ).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>ย่านความถี่ที่ขอรับอนุญาต *</label>
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {(
                        [
                          ["10m_28mhz", "๑๐ เมตร (28 MHz)"],
                          ["2m_144mhz", "๒ เมตร (144 MHz)"],
                        ] as [FrequencyBandOption, string][]
                      ).map(([val, label]) => (
                        <label
                          key={val}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer text-xs sm:text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={form.frequencyBands.includes(val)}
                            onChange={() => toggleBand(val)}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Frequency Coordination right above the dropdowns */}
                <FrequencyCoordinationCard
                  latitude={form.latitude}
                  longitude={form.longitude}
                  stationType={form.stationType}
                  selectedFreq1={form.expectedFrequency1}
                  selectedFreq2={form.expectedFrequency2}
                  onSelectFreq1={(val) =>
                    setForm((prev) => ({
                      ...prev,
                      expectedFrequency1: val,
                      ...(prev.expectedFrequency2 === val
                        ? { expectedFrequency2: "" }
                        : {}),
                    }))
                  }
                  onSelectFreq2={(val) =>
                    setForm((prev) => ({ ...prev, expectedFrequency2: val }))
                  }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>
                      ความถี่ที่คาดว่าจะใช้งาน (ความถี่ที่ ๑)
                    </label>
                    <select
                      value={form.expectedFrequency1}
                      onChange={(e) => {
                        const next1 = e.target.value;
                        setForm({
                          ...form,
                          expectedFrequency1: next1,
                          ...(form.expectedFrequency2 === next1
                            ? { expectedFrequency2: "" }
                            : {}),
                        });
                      }}
                      className={`${inputClass} font-mono`}
                    >
                      <option value="">-- เลือกความถี่ที่ ๑ --</option>
                      <optgroup label="Digital (V74–V78, V84–V86)">
                        {AR01_DIGITAL_FREQUENCIES.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.value}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Analog (V79–V83, V87–V89)">
                        {AR01_ANALOG_FREQUENCIES.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.value}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>
                      ความถี่ที่คาดว่าจะใช้งาน (ความถี่ที่ ๒)
                    </label>
                    <select
                      value={form.expectedFrequency2}
                      onChange={(e) =>
                        setForm({ ...form, expectedFrequency2: e.target.value })
                      }
                      className={`${inputClass} font-mono`}
                    >
                      <option value="">ไม่ระบุ</option>
                      <optgroup label="Digital (V74–V78, V84–V86)">
                        {AR01_DIGITAL_FREQUENCIES.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            disabled={opt.value === form.expectedFrequency1}
                          >
                            {opt.value}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Analog (V79–V83, V87–V89)">
                        {AR01_ANALOG_FREQUENCIES.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            disabled={opt.value === form.expectedFrequency1}
                          >
                            {opt.value}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Section 5 */}
          {step === 3 && (
            <div className="space-y-6">
              <h2 className="text-base font-bold">ส่วนที่ ๕ ข้อมูลอุปกรณ์และสายอากาศ</h2>

              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sameTxRxTransceiver}
                  onChange={(e) =>
                    setForm({ ...form, sameTxRxTransceiver: e.target.checked })
                  }
                />
                <span>เครื่องวิทยุคมนาคม ภาคส่งและภาครับ เป็นเครื่องเดียวกัน</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className={labelClass}>ตราอักษร (ภาคส่ง)</label>
                  <input
                    type="text"
                    value={form.txBrand}
                    onChange={(e) => setForm({ ...form, txBrand: e.target.value })}
                    placeholder="เช่น ICOM, YAESU"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>รุ่น (ภาคส่ง)</label>
                  <input
                    type="text"
                    value={form.txModel}
                    onChange={(e) => setForm({ ...form, txModel: e.target.value })}
                    placeholder="เช่น IC-2300-T"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>กำลังส่ง (วัตต์)</label>
                  <input
                    type="text"
                    value={form.txPowerWatts}
                    onChange={(e) =>
                      setForm({ ...form, txPowerWatts: e.target.value })
                    }
                    placeholder="เช่น 10"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              {!form.sameTxRxTransceiver && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>ตราอักษร (ภาครับ)</label>
                    <input
                      type="text"
                      value={form.rxBrand}
                      onChange={(e) =>
                        setForm({ ...form, rxBrand: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>รุ่น (ภาครับ)</label>
                    <input
                      type="text"
                      value={form.rxModel}
                      onChange={(e) =>
                        setForm({ ...form, rxModel: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className={labelClass}>รองรับ FM Narrow</label>
                  <select
                    value={form.supportsFmNarrow}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        supportsFmNarrow: e.target.value as "yes" | "no",
                      })
                    }
                    className={inputClass}
                  >
                    <option value="yes">รองรับ</option>
                    <option value="no">ไม่รองรับ</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>รองรับ CTCSS</label>
                  <select
                    value={form.supportsCtcss}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        supportsCtcss: e.target.value as "yes" | "no",
                      })
                    }
                    className={inputClass}
                  >
                    <option value="yes">รองรับ</option>
                    <option value="no">ไม่รองรับ</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>รองรับ DTMF</label>
                  <select
                    value={form.dtmfSupport}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        dtmfSupport: e.target.value as
                          | "hardware"
                          | "software"
                          | "no",
                      })
                    }
                    className={inputClass}
                  >
                    <option value="hardware">รองรับด้วย Hardware</option>
                    <option value="software">รองรับด้วย Software</option>
                    <option value="no">ไม่รองรับ</option>
                  </select>
                </div>
              </div>

              {/* Antenna TX */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.sameTxRxAntenna}
                    onChange={(e) =>
                      setForm({ ...form, sameTxRxAntenna: e.target.checked })
                    }
                  />
                  <span>สายอากาศภาคส่งและภาครับ เป็นต้นเดียวกัน</span>
                </label>

                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  สายอากาศ — ภาคส่ง
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={labelClass}>ชนิดสายอากาศ</label>
                    <select
                      value={form.txAntenna.pattern}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          txAntenna: {
                            ...form.txAntenna,
                            pattern: e.target.value as AntennaPatternOption | "",
                          },
                        })
                      }
                      className={inputClass}
                    >
                      <option value="omni">รอบตัว</option>
                      <option value="semi_omni">กึ่งรอบตัว</option>
                      <option value="directional">ทิศทาง</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>อัตราขยาย (dBd)</label>
                    <input
                      type="text"
                      value={form.txAntenna.gainDbd}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          txAntenna: { ...form.txAntenna, gainDbd: e.target.value },
                        })
                      }
                      placeholder="เช่น 6.5"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>ความสูงจากพื้นดิน (เมตร)</label>
                    <input
                      type="text"
                      value={form.txAntenna.heightMeters}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          txAntenna: {
                            ...form.txAntenna,
                            heightMeters: e.target.value,
                          },
                        })
                      }
                      placeholder="เช่น 15"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>ทิศทาง (องศา, เหนือ = 0)</label>
                    <input
                      type="text"
                      value={form.txAntenna.azimuthDeg}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          txAntenna: {
                            ...form.txAntenna,
                            azimuthDeg: e.target.value,
                          },
                        })
                      }
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>ชนิดสายนำสัญญาณ</label>
                    <input
                      type="text"
                      list="feedline-presets"
                      value={form.txAntenna.feedlineType}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          txAntenna: {
                            ...form.txAntenna,
                            feedlineType: e.target.value,
                          },
                        })
                      }
                      placeholder="เลือกหรือพิมพ์ เช่น 10D-FB, RG-8, LMR-400"
                      className={inputClass}
                    />
                    <datalist id="feedline-presets">
                      {FEEDLINE_PRESETS.map((p) => (
                        <option key={p.name} value={p.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className={labelClass}>ความยาวสายนำสัญญาณ</label>
                    <input
                      type="text"
                      value={form.txAntenna.feedlineLength}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          txAntenna: {
                            ...form.txAntenna,
                            feedlineLength: e.target.value,
                          },
                        })
                      }
                      placeholder="เช่น 20 เมตร"
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className={labelClass}>
                      อธิบายลักษณะสายอากาศเพิ่มเติม (รุ่น, ผู้ผลิต, ลักษณะการติดตั้ง)
                    </label>
                    <input
                      type="text"
                      value={form.txAntenna.description}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          txAntenna: {
                            ...form.txAntenna,
                            description: e.target.value,
                          },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                {!form.sameTxRxAntenna && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      สายอากาศ — ภาครับ
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className={labelClass}>ชนิดสายอากาศ</label>
                        <select
                          value={form.rxAntenna.pattern}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              rxAntenna: {
                                ...form.rxAntenna,
                                pattern: e.target.value as
                                  | AntennaPatternOption
                                  | "",
                              },
                            })
                          }
                          className={inputClass}
                        >
                          <option value="omni">รอบตัว</option>
                          <option value="semi_omni">กึ่งรอบตัว</option>
                          <option value="directional">ทิศทาง</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelClass}>อัตราขยาย (dBd)</label>
                        <input
                          type="text"
                          value={form.rxAntenna.gainDbd}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              rxAntenna: {
                                ...form.rxAntenna,
                                gainDbd: e.target.value,
                              },
                            })
                          }
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>ความสูงจากพื้นดิน (เมตร)</label>
                        <input
                          type="text"
                          value={form.rxAntenna.heightMeters}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              rxAntenna: {
                                ...form.rxAntenna,
                                heightMeters: e.target.value,
                              },
                            })
                          }
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>ชนิดสายนำสัญญาณ</label>
                        <input
                          type="text"
                          value={form.rxAntenna.feedlineType}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              rxAntenna: {
                                ...form.rxAntenna,
                                feedlineType: e.target.value,
                              },
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>ความยาวสายนำสัญญาณ</label>
                        <input
                          type="text"
                          value={form.rxAntenna.feedlineLength}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              rxAntenna: {
                                ...form.rxAntenna,
                                feedlineLength: e.target.value,
                              },
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>ทิศทาง (องศา)</label>
                        <input
                          type="text"
                          value={form.rxAntenna.azimuthDeg}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              rxAntenna: {
                                ...form.rxAntenna,
                                azimuthDeg: e.target.value,
                              },
                            })
                          }
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {/* Real-time RF Propagation Estimate */}
              <PropagationPreviewCard payload={form} compact />
            </div>
          )}

          {/* STEP 4: Section 6 & 7 */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="space-y-4">
                <h2 className="text-base font-bold">
                  ส่วนที่ ๖ ผู้ประสานงานกรณีต้องการปิดการใช้งาน (Closedown)
                </h2>

                {/* Coordinator 1 */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">ผู้ประสานงานที่ ๑ *</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          coordinator1: {
                            ...form.coordinator1,
                            fullName: form.applicantName,
                            callsign: form.applicantCallsign,
                            mobilePhone: form.mobilePhone,
                          },
                        })
                      }
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      ใช้ข้อมูลผู้ขอรับอนุญาต
                    </button>
                  </div>

                  <div>
                    <label className={labelClass}>เวลาที่สามารถปิดสถานีได้ (นาที)</label>
                    <div className="flex flex-wrap gap-2">
                      {([5, 10, 15, 20, 25, 30] as ClosedownMinutesOption[]).map(
                        (m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                coordinator1: {
                                  ...form.coordinator1,
                                  responseMinutes: m,
                                },
                              })
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition ${
                              form.coordinator1.responseMinutes === m
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {m} นาที
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>ชื่อ - นามสกุล *</label>
                      <input
                        type="text"
                        value={form.coordinator1.fullName}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            coordinator1: {
                              ...form.coordinator1,
                              fullName: e.target.value,
                            },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>สัญญาณเรียกขาน</label>
                      <input
                        type="text"
                        value={form.coordinator1.callsign}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            coordinator1: {
                              ...form.coordinator1,
                              callsign: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        className={`${inputClass} font-mono uppercase`}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>โทรศัพท์เคลื่อนที่ *</label>
                      <input
                        type="tel"
                        value={form.coordinator1.mobilePhone}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            coordinator1: {
                              ...form.coordinator1,
                              mobilePhone: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                </div>

                {/* Coordinator 2 (Optional) */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                  <div className="text-xs font-bold">
                    ผู้ประสานงานที่ ๒ (ไม่บังคับ)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {([5, 10, 15, 20, 25, 30] as ClosedownMinutesOption[]).map(
                      (m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              coordinator2: {
                                ...form.coordinator2,
                                responseMinutes:
                                  form.coordinator2.responseMinutes === m
                                    ? null
                                    : m,
                              },
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition ${
                            form.coordinator2.responseMinutes === m
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {m} นาที
                        </button>
                      ),
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>ชื่อ - นามสกุล</label>
                      <input
                        type="text"
                        value={form.coordinator2.fullName}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            coordinator2: {
                              ...form.coordinator2,
                              fullName: e.target.value,
                            },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>สัญญาณเรียกขาน</label>
                      <input
                        type="text"
                        value={form.coordinator2.callsign}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            coordinator2: {
                              ...form.coordinator2,
                              callsign: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        className={`${inputClass} font-mono uppercase`}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>โทรศัพท์เคลื่อนที่</label>
                      <input
                        type="tel"
                        value={form.coordinator2.mobilePhone}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            coordinator2: {
                              ...form.coordinator2,
                              mobilePhone: e.target.value,
                            },
                          })
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 7 DTMF */}
              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold">
                    ส่วนที่ ๗ วิธีการใช้งานสถานีด้วย DTMF
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, dtmfInstructions: DTMF_TEMPLATE })
                    }
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    ใส่ข้อความตัวอย่าง
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={form.dtmfInstructions}
                  onChange={(e) =>
                    setForm({ ...form, dtmfInstructions: e.target.value })
                  }
                  className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* STEP 5: Section 8 Review & Submit */}
          {step === 5 && (
            <div className="space-y-5">
              <h2 className="text-base font-bold">
                ส่วนที่ ๘ ตรวจสอบข้อมูลและรับรองเอกสาร
              </h2>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 text-sm space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">ผู้ขอรับอนุญาต: </span>
                    <strong>
                      {form.applicantName || "-"} ({form.applicantCallsign || "-"})
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">เบอร์โทร: </span>
                    <strong className="font-mono">{form.mobilePhone || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">จังหวัดที่ตั้งสถานี: </span>
                    <strong>{form.stationProvince || "-"}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ประเภทสถานี: </span>
                    <strong>{STATION_TYPE_LABELS[form.stationType]}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">เหตุผล: </span>
                    <strong>{APPLICATION_REASON_LABELS[form.reason]}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ความถี่: </span>
                    <strong className="font-mono">
                      {form.expectedFrequency1 || "-"}
                      {form.expectedFrequency2 ? ` / ${form.expectedFrequency2}` : ""}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">พิกัด / Grid: </span>
                    <strong className="font-mono">
                      {form.latitude || "-"}, {form.longitude || "-"} ({form.gridLocator || "-"})
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ผู้ประสานงานปิดสถานี: </span>
                    <strong>
                      {form.coordinator1.fullName || "-"} ({form.coordinator1.mobilePhone || "-"})
                    </strong>
                  </div>
                </div>
              </div>

              <PropagationPreviewCard payload={form} compact />

              <div>
                <label className={labelClass}>วันที่ยื่นคำขอ (จะแสดงเป็น พ.ศ. ใน PDF)</label>
                <input
                  type="date"
                  value={form.submittedDateIso}
                  onChange={(e) =>
                    setForm({ ...form, submittedDateIso: e.target.value })
                  }
                  className={`${inputClass} max-w-xs font-mono`}
                />
              </div>

              {/* Applicant Signature (Optional: Draw on screen or Upload PNG/JPG/WebP) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <PenTool className="w-3.5 h-3.5 text-blue-600" />
                    <span>ลายเซ็นผู้ขอรับอนุญาต (ส่วนที่ ๘ — ไม่บังคับ)</span>
                  </div>
                  {form.applicantSignatureDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          applicantSignatureDataUrl: "",
                        }))
                      }
                      className="text-xs text-rose-600 hover:underline"
                    >
                      ลบลายเซ็น
                    </button>
                  )}
                </div>

                {form.applicantSignatureDataUrl ? (
                  <div className="h-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center p-2">
                    <img
                      src={form.applicantSignatureDataUrl}
                      alt="ลายเซ็นผู้ขอรับอนุญาต"
                      className="max-h-20 max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-20 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-900/50 flex items-center justify-center text-xs text-slate-400">
                    ยังไม่ได้แนบลายเซ็น (สามารถวาดบนหน้าจอ อัปโหลดรูป หรือพิมพ์ PDF ไปเซ็นสดได้)
                  </div>
                )}

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowSignaturePad(true)}
                    className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    <span>วาดลายเซ็นบนหน้าจอ</span>
                  </button>
                  <label className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>อัปโหลดรูปลายเซ็น (PNG/JPG)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleApplicantSignatureFile(f);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                ข้าพเจ้าเข้าใจและยินดีให้ความร่วมมือในการให้ข้อมูลเพิ่มเติม หากได้รับการร้องขอหรือการตรวจสอบการใช้งานความถี่ใกล้เคียง เพื่อการอนุญาตให้กับสถานีวิทยุสมัครเล่นอื่นๆ รวมถึงการร้องขอให้เปลี่ยนความถี่ในภายหลังที่ได้รับอนุญาต และขอรับรองว่าข้อมูลดังกล่าวข้างต้นเป็นความจริงทุกประการ
              </p>
            </div>
          )}

          {/* Footer Navigation (Sticky on mobile with safe-area) */}
          <div className="fixed sm:static inset-x-0 bottom-0 z-30 bg-white/95 dark:bg-slate-900/95 sm:bg-transparent sm:dark:bg-transparent backdrop-blur-md sm:backdrop-blur-none border-t border-slate-200 dark:border-slate-800 sm:border-slate-100 sm:dark:border-slate-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-0 sm:pb-0 sm:pt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => {
                setStep((s) => Math.max(1, s - 1));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="h-11 sm:h-10 inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ย้อนกลับ</span>
            </button>

            {step < 5 ? (
              <button
                type="button"
                onClick={() => {
                  setStep((s) => Math.min(5, s + 1));
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="flex-1 sm:flex-none h-11 sm:h-10 inline-flex items-center justify-center gap-1.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
              >
                <span>ถัดไป</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="flex-1 sm:flex-none h-11 sm:h-10 inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition"
              >
                <Send className="w-4 h-4" />
                <span>
                  {submitting
                    ? "กำลังบันทึก..."
                    : isRevisionMode
                      ? "ส่งฉบับแก้ไขกลับ กสทช."
                      : "บันทึก & ออกไฟล์ PDF"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      <SignaturePadModal
        open={showSignaturePad}
        onClose={() => setShowSignaturePad(false)}
        onSave={(file) => {
          setShowSignaturePad(false);
          handleApplicantSignatureFile(file);
        }}
      />
    </div>
  );
}
