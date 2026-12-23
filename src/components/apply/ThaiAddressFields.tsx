"use client";

import { useEffect, useMemo, useState } from "react";
import type { AddressBlock } from "@/domain/ar01-types";
import type { ThaiAddressMatch } from "@/data/thai-address";

interface ThaiAddressFieldsProps {
  value: AddressBlock;
  onChange: (next: AddressBlock) => void;
  addressLabel?: string;
}

export function ThaiAddressFields({
  value,
  onChange,
  addressLabel = "ที่อยู่ (บ้านเลขที่ หมู่ ซอย ถนน)",
}: ThaiAddressFieldsProps) {
  const [matches, setMatches] = useState<ThaiAddressMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [lookupZip, setLookupZip] = useState("");

  useEffect(() => {
    const zip = value.postalCode.trim();
    if (!/^\d{5}$/.test(zip)) {
      setMatches([]);
      setLookupZip("");
      return;
    }
    if (zip === lookupZip) return;

    let cancelled = false;
    setLoading(true);
    fetch(`/api/thai-address?zip=${encodeURIComponent(zip)}`)
      .then((res) => res.json())
      .then((data: { matches?: ThaiAddressMatch[] }) => {
        if (cancelled) return;
        const list = data.matches ?? [];
        setMatches(list);
        setLookupZip(zip);

        if (list.length > 0) {
          const provinces = Array.from(new Set(list.map((m) => m.province)));
          const nextProv =
            provinces.includes(value.province)
              ? value.province
              : provinces.length === 1
                ? provinces[0]
                : "";

          const districts = Array.from(
            new Set(
              list
                .filter((m) => !nextProv || m.province === nextProv)
                .map((m) => m.district),
            ),
          );
          const nextDist =
            districts.includes(value.district)
              ? value.district
              : districts.length === 1
                ? districts[0]
                : "";

          const subdistricts = Array.from(
            new Set(
              list
                .filter(
                  (m) =>
                    (!nextProv || m.province === nextProv) &&
                    (!nextDist || m.district === nextDist),
                )
                .map((m) => m.subdistrict),
            ),
          );
          const nextSub =
            subdistricts.includes(value.subdistrict)
              ? value.subdistrict
              : subdistricts.length === 1
                ? subdistricts[0]
                : "";

          onChange({
            ...value,
            province: nextProv,
            district: nextDist,
            subdistrict: nextSub,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setMatches([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.postalCode]);

  const provinceOptions = useMemo(
    () => Array.from(new Set(matches.map((m) => m.province))),
    [matches],
  );

  const districtOptions = useMemo(
    () =>
      Array.from(
        new Set(
          matches
            .filter((m) => !value.province || m.province === value.province)
            .map((m) => m.district),
        ),
      ),
    [matches, value.province],
  );

  const subdistrictOptions = useMemo(
    () =>
      Array.from(
        new Set(
          matches
            .filter(
              (m) =>
                (!value.province || m.province === value.province) &&
                (!value.district || m.district === value.district),
            )
            .map((m) => m.subdistrict),
        ),
      ),
    [matches, value.province, value.district],
  );

  const hasMatches = matches.length > 0;
  const inputClass =
    "w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass =
    "block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:col-span-2">
      {/* Address line */}
      <div className="sm:col-span-2">
        <label className={labelClass}>{addressLabel}</label>
        <input
          type="text"
          value={value.addressLine}
          onChange={(e) => onChange({ ...value, addressLine: e.target.value })}
          placeholder="บ้านเลขที่ หมู่ ซอย ถนน"
          className={inputClass}
        />
      </div>

      {/* 1. Postal Code FIRST */}
      <div>
        <label className={labelClass}>
          รหัสไปรษณีย์ (กรอก 5 หลักเพื่อเลือกจังหวัด/อำเภอ/ตำบล)
        </label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={5}
          value={value.postalCode}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 5);
            onChange({ ...value, postalCode: digits });
          }}
          placeholder="เช่น 10110, 20130, 57000"
          className={`${inputClass} font-mono`}
        />
        {loading && (
          <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-1">
            กำลังค้นหารหัสไปรษณีย์...
          </p>
        )}
        {!loading &&
          /^\d{5}$/.test(value.postalCode) &&
          lookupZip === value.postalCode &&
          matches.length === 0 && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
              ไม่พบรหัสไปรษณีย์นี้ในฐานข้อมูล — สามารถกรอกจังหวัด/อำเภอ/ตำบลเองได้
            </p>
          )}
      </div>

      {/* 2. Province */}
      <div>
        <label className={labelClass}>จังหวัด</label>
        {hasMatches ? (
          <select
            value={value.province}
            onChange={(e) => {
              const nextProv = e.target.value;
              const dists = Array.from(
                new Set(
                  matches
                    .filter((m) => m.province === nextProv)
                    .map((m) => m.district),
                ),
              );
              const nextDist = dists.length === 1 ? dists[0] : "";
              const subs = Array.from(
                new Set(
                  matches
                    .filter(
                      (m) =>
                        m.province === nextProv &&
                        (!nextDist || m.district === nextDist),
                    )
                    .map((m) => m.subdistrict),
                ),
              );
              onChange({
                ...value,
                province: nextProv,
                district: nextDist,
                subdistrict: subs.length === 1 ? subs[0] : "",
              });
            }}
            className={inputClass}
          >
            <option value="">-- เลือกจังหวัด --</option>
            {provinceOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            value={value.province}
            onChange={(e) => onChange({ ...value, province: e.target.value })}
            placeholder="จังหวัด"
            className={inputClass}
          />
        )}
      </div>

      {/* 3. District */}
      <div>
        <label className={labelClass}>อำเภอ / เขต</label>
        {hasMatches ? (
          <select
            value={value.district}
            onChange={(e) => {
              const nextDist = e.target.value;
              const subs = Array.from(
                new Set(
                  matches
                    .filter(
                      (m) =>
                        (!value.province || m.province === value.province) &&
                        m.district === nextDist,
                    )
                    .map((m) => m.subdistrict),
                ),
              );
              onChange({
                ...value,
                district: nextDist,
                subdistrict: subs.length === 1 ? subs[0] : "",
              });
            }}
            className={inputClass}
          >
            <option value="">-- เลือกอำเภอ/เขต --</option>
            {districtOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            value={value.district}
            onChange={(e) => onChange({ ...value, district: e.target.value })}
            placeholder="อำเภอ / เขต"
            className={inputClass}
          />
        )}
      </div>

      {/* 4. Subdistrict */}
      <div>
        <label className={labelClass}>ตำบล / แขวง</label>
        {hasMatches ? (
          <select
            value={value.subdistrict}
            onChange={(e) => onChange({ ...value, subdistrict: e.target.value })}
            className={inputClass}
          >
            <option value="">-- เลือกตำบล/แขวง --</option>
            {subdistrictOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            value={value.subdistrict}
            onChange={(e) => onChange({ ...value, subdistrict: e.target.value })}
            placeholder="ตำบล / แขวง"
            className={inputClass}
          />
        )}
      </div>
    </div>
  );
}
