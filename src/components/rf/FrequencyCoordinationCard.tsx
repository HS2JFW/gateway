"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RadioTower,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import type { StationTypeOption } from "@/domain/ar01-types";
import type {
  CoordinationVerdict,
  FrequencyCoordinationResult,
} from "@/domain/frequency-coordination";

interface FrequencyCoordinationCardProps {
  latitude: string;
  longitude: string;
  stationType: StationTypeOption;
  selectedFreq1: string;
  selectedFreq2: string;
  excludeReferenceCode?: string;
  onSelectFreq1?: (value: string) => void;
  onSelectFreq2?: (value: string) => void;
}

const VERDICT_STYLE: Record<
  CoordinationVerdict,
  { badge: string; label: string }
> = {
  recommended: {
    badge:
      "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
    label: "แนะนำ / ปลอดภัย",
  },
  caution: {
    badge:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
    label: "ควรระวัง",
  },
  conflict: {
    badge:
      "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
    label: "เสี่ยงรบกวน",
  },
};

export function FrequencyCoordinationCard({
  latitude,
  longitude,
  stationType,
  selectedFreq1,
  selectedFreq2,
  excludeReferenceCode,
  onSelectFreq1,
  onSelectFreq2,
}: FrequencyCoordinationCardProps) {
  const [result, setResult] = useState<FrequencyCoordinationResult | null>(
    null,
  );
  const [loading, setLoading] = useState(false);

  const latNum = Number(latitude);
  const lngNum = Number(longitude);
  const hasValidCoords =
    latitude.trim() !== "" &&
    longitude.trim() !== "" &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum);

  useEffect(() => {
    if (!hasValidCoords) {
      setResult(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      fetch("/api/frequency-coordination", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: latNum,
          longitude: lngNum,
          stationType,
          ...(excludeReferenceCode ? { excludeReferenceCode } : {}),
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: FrequencyCoordinationResult | null) => {
          if (!cancelled) setResult(data);
        })
        .catch(() => {
          if (!cancelled) setResult(null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasValidCoords, latNum, lngNum, stationType, excludeReferenceCode]);

  if (!hasValidCoords) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3.5 text-xs text-slate-500 flex items-center gap-2">
        <RadioTower className="w-4 h-4 shrink-0 text-slate-400" />
        <span>
          กรอกหรือปักหมุดพิกัด <strong>Latitude / Longitude</strong> ในส่วนที่ 4 เพื่อประเมินและแนะนำช่องความถี่ที่ไม่รบกวนสถานีเดิม
        </span>
      </div>
    );
  }

  const eval1 = result?.evaluations.find((e) => e.option.value === selectedFreq1);
  const eval2 = result?.evaluations.find((e) => e.option.value === selectedFreq2);

  return (
    <div className="rounded-xl border border-cyan-200 dark:border-cyan-900/70 bg-cyan-50/30 dark:bg-cyan-950/20 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <RadioTower className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
          <span className="text-xs font-bold text-cyan-950 dark:text-cyan-200">
            ระบบประเมินและแนะนำความถี่ที่เหมาะสม (Frequency Coordination)
          </span>
        </div>
        {loading ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-cyan-700 dark:text-cyan-300">
            <RefreshCw className="w-3 h-3 animate-spin" />
            กำลังตรวจสอบกับสถานีเดิม...
          </span>
        ) : (
          result && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              เทียบกับ {result.referenceStationCount} สถานี (Co-channel &lt;{" "}
              {result.coChannelMinKm} กม. / ข้างเคียง &lt;{" "}
              {result.adjacentChannelMinKm} กม.)
            </span>
          )
        )}
      </div>

      {/* Advisory warning if currently selected frequency conflicts */}
      {eval1 && eval1.verdict !== "recommended" && (
        <div
          className={`rounded-lg px-3 py-2 text-xs border flex items-start gap-2 ${
            eval1.verdict === "conflict"
              ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              : "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200"
          }`}
        >
          {eval1.verdict === "conflict" ? (
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div>
            <strong>ความถี่ที่ ๑ ({eval1.option.value}):</strong> {eval1.summary}
          </div>
        </div>
      )}

      {eval2 && eval2.verdict !== "recommended" && (
        <div
          className={`rounded-lg px-3 py-2 text-xs border flex items-start gap-2 ${
            eval2.verdict === "conflict"
              ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              : "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200"
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>ความถี่ที่ ๒ ({eval2.option.value}):</strong> {eval2.summary}
          </div>
        </div>
      )}

      {/* Ranked Channel Table */}
      {result && result.evaluations.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {result.evaluations.map((ev) => {
              const style = VERDICT_STYLE[ev.verdict];
              const isF1 = ev.option.value === selectedFreq1;
              const isF2 = ev.option.value === selectedFreq2;
              return (
                <div
                  key={ev.option.value}
                  className={`px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-xs ${
                    isF1 || isF2
                      ? "bg-blue-50/60 dark:bg-blue-950/30"
                      : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {ev.option.value}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${style.badge}`}
                      >
                        {style.label}
                      </span>
                      {isF1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-600 text-white font-medium">
                          ความถี่ที่ ๑
                        </span>
                      )}
                      {isF2 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-600 text-white font-medium">
                          ความถี่ที่ ๒
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {ev.summary}
                    </div>
                  </div>

                  {(onSelectFreq1 || onSelectFreq2) && (
                    <div className="flex items-center gap-1 shrink-0">
                      {onSelectFreq1 && (
                        <button
                          type="button"
                          onClick={() => onSelectFreq1(ev.option.value)}
                          className={`h-7 px-2 rounded-md text-[11px] font-medium border transition ${
                            isF1
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                          }`}
                        >
                          {isF1 ? (
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> ช่อง ๑
                            </span>
                          ) : (
                            "ใช้เป็นช่อง ๑"
                          )}
                        </button>
                      )}
                      {onSelectFreq2 && !isF1 && (
                        <button
                          type="button"
                          onClick={() => onSelectFreq2(ev.option.value)}
                          className={`h-7 px-2 rounded-md text-[11px] font-medium border transition ${
                            isF2
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                          }`}
                        >
                          {isF2 ? "ช่อง ๒" : "ช่อง ๒"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
