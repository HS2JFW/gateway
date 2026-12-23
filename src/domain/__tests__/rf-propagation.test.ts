import { describe, expect, it } from "vitest";
import type { Ar01FormPayload } from "@/domain/ar01-types";
import {
  computeAnalyticalPropagation,
  estimateFeedlineLossPer100m,
  knifeEdgeDiffractionLossDb,
} from "@/domain/rf-propagation";

const BASE_PAYLOAD: Ar01FormPayload = {
  locationConsent: "agree",
  applicantName: "ทดสอบ RF",
  applicantCallsign: "HS2JFW",
  applicantAddress: {
    addressLine: "",
    subdistrict: "",
    district: "",
    province: "ชลบุรี",
    postalCode: "20130",
  },
  homePhone: "",
  mobilePhone: "081-0000000",
  email: "test@example.com",
  stationProvince: "ชลบุรี",
  stationType: "echolink",
  reason: "new",
  frequencyBands: ["2m_144mhz"],
  expectedFrequency1: "145.7500 MHz (V80 Analog)",
  expectedFrequency2: "",
  latitude: "13.285500",
  longitude: "100.924500",
  gridLocator: "OK03LG",
  sameAddressAsApplicant: true,
  stationAddress: {
    addressLine: "",
    subdistrict: "",
    district: "",
    province: "",
    postalCode: "",
  },
  sameTxRxTransceiver: true,
  txBrand: "ICOM",
  txModel: "IC-2300-T",
  txPowerWatts: "10",
  rxBrand: "",
  rxModel: "",
  supportsFmNarrow: "yes",
  supportsCtcss: "yes",
  dtmfSupport: "hardware",
  sameTxRxAntenna: true,
  txAntenna: {
    pattern: "omni",
    description: "Diamond X-300",
    azimuthDeg: "0",
    gainDbd: "6.5",
    heightMeters: "15",
    feedlineType: "10D-FB",
    feedlineLength: "20 เมตร",
  },
  rxAntenna: {
    pattern: "",
    description: "",
    azimuthDeg: "",
    gainDbd: "",
    heightMeters: "",
    feedlineType: "",
    feedlineLength: "",
  },
  coordinator1: {
    responseMinutes: 10,
    fullName: "ทดสอบ",
    callsign: "HS2JFW",
    mobilePhone: "081-0000000",
  },
  coordinator2: {
    responseMinutes: null,
    fullName: "",
    callsign: "",
    mobilePhone: "",
  },
  dtmfInstructions: "",
  submittedDateIso: "2026-12-23",
};

describe("RF Propagation & Link Budget Engine", () => {
  it("computes ERP, EIRP, Feedline Loss, LOS, and 3-tier coverage polygons", () => {
    const est = computeAnalyticalPropagation(BASE_PAYLOAD);
    expect(est.valid).toBe(true);
    expect(est.txPowerDbm).toBe(40);
    expect(est.feedlineLossDb).toBe(1); // 20m of 10D-FB @ 5.0 dB/100m
    expect(est.erpWatts).toBeGreaterThan(20);
    expect(est.eirpWatts).toBeGreaterThan(est.erpWatts);
    expect(est.radioHorizonKm).toBeGreaterThan(18);
    expect(est.tiers).toHaveLength(3);
    // Fringe > Mobile > Handheld radius
    const [fringe, good, strong] = est.tiers;
    expect(fringe.maxRadiusKm).toBeGreaterThan(good.maxRadiusKm);
    expect(good.maxRadiusKm).toBeGreaterThan(strong.maxRadiusKm);
    expect(strong.polygon.length).toBe(37); // 36 radials + closing point
  });

  it("estimates coax losses and ITU-R knife-edge diffraction loss", () => {
    expect(estimateFeedlineLossPer100m("RG-58")).toBeGreaterThan(
      estimateFeedlineLossPer100m("10D-FB"),
    );
    expect(knifeEdgeDiffractionLossDb(-1)).toBe(0);
    expect(knifeEdgeDiffractionLossDb(0)).toBeGreaterThan(5.5);
    expect(knifeEdgeDiffractionLossDb(2)).toBeGreaterThan(18);
  });
});
