import { describe, expect, it } from "vitest";
import { haversineKm, maidenheadToLatLng } from "@/domain/maidenhead";
import {
  parseChannel,
  parseMode,
  parseSheetValues,
  parseThaiDateToIso,
} from "@/domain/parser";
import { stationsToCsv } from "@/domain/csv";
import { MOCK_SHEET_VALUES } from "@/data/mock-stations";

describe("maidenheadToLatLng", () => {
  it("converts 6-character Grid Locator OK09AT to Chiang Rai coordinates", () => {
    const coords = maidenheadToLatLng("OK09AT");
    expect(coords).not.toBeNull();
    expect(coords!.lat).toBeGreaterThan(19.5);
    expect(coords!.lat).toBeLessThan(20.1);
    expect(coords!.lng).toBeGreaterThan(99.8);
    expect(coords!.lng).toBeLessThan(100.3);
  });

  it("returns null for invalid locators", () => {
    expect(maidenheadToLatLng("")).toBeNull();
    expect(maidenheadToLatLng("ZZ99")).toBeNull();
    expect(maidenheadToLatLng("INVALID")).toBeNull();
  });
});

describe("parseMode & parseChannel & parseThaiDateToIso", () => {
  it("splits signalMode and linkedNetwork from bracketed Mode string", () => {
    expect(parseMode("Analog Voice [EchoLink]")).toEqual({
      signalMode: "Analog Voice",
      linkedNetwork: "EchoLink",
    });
    expect(parseMode("Digital Voice [DMR]")).toEqual({
      signalMode: "Digital Voice",
      linkedNetwork: "DMR",
    });
  });

  it("extracts channelCode, frequencyMhz, and band from Channel string", () => {
    const vhf = parseChannel("V81 - 145.7625 MHz");
    expect(vhf.channelCode).toBe("V81");
    expect(vhf.frequencyMhz).toBe(145.7625);
    expect(vhf.band).toBe("VHF");

    const uhf = parseChannel("U12 - 438.5250 MHz");
    expect(uhf.channelCode).toBe("U12");
    expect(uhf.frequencyMhz).toBe(438.525);
    expect(uhf.band).toBe("UHF");
  });

  it("parses Thai Buddhist Era slash and text dates", () => {
    expect(parseThaiDateToIso("13/6/2561")).toBe("2018-06-13");
    expect(parseThaiDateToIso("12 มิถุนายน 2563")).toBe("2020-06-12");
  });
});

describe("parseSheetValues", () => {
  it("detects coordinate vs Grid Locator mismatch > 100 km on E25BA", () => {
    const stations = parseSheetValues(MOCK_SHEET_VALUES);
    const e25ba = stations.find((s) => s.callsign === "E25BA");
    expect(e25ba).toBeDefined();
    expect(e25ba!.coordinateSource).toBe("sheet");
    expect(e25ba!.linkedNetwork).toBe("EchoLink");
    expect(e25ba!.signalMode).toBe("Analog Voice");
    expect(e25ba!.ctcssCopyValue).toBe("77.0");
    expect(e25ba!.province).toBe("เชียงราย");
    expect(e25ba!.region).toBe("ภาคเหนือ");
    expect(
      e25ba!.qualityIssues.some(
        (i) => i.code === "coordinate_locator_mismatch",
      ),
    ).toBe(true);
  });

  it("falls back to Grid Locator coordinates when Lat/Long are blank", () => {
    const stations = parseSheetValues(MOCK_SHEET_VALUES);
    const hs1ay = stations.find((s) => s.callsign === "HS1AY-L");
    expect(hs1ay).toBeDefined();
    expect(hs1ay!.coordinateSource).toBe("locator_fallback");
    expect(hs1ay!.latitude).not.toBeNull();
    expect(hs1ay!.longitude).not.toBeNull();
    expect(
      hs1ay!.qualityIssues.some((i) => i.code === "locator_fallback"),
    ).toBe(true);
  });

  it("marks rows without Lat/Long and Locator as missing without crashing", () => {
    const stations = parseSheetValues(MOCK_SHEET_VALUES);
    const e27trd = stations.find((s) => s.callsign === "E27TRD");
    expect(e27trd).toBeDefined();
    expect(e27trd!.coordinateSource).toBe("missing");
    expect(e27trd!.latitude).toBeNull();
    expect(
      e27trd!.qualityIssues.some((i) => i.code === "missing_coordinates"),
    ).toBe(true);
  });

  it("normalizes กทม. to กรุงเทพมหานคร and drops non-allowlisted columns", () => {
    const stations = parseSheetValues(MOCK_SHEET_VALUES);
    const bkk = stations.find((s) => s.callsign === "HS0AC-L");
    expect(bkk).toBeDefined();
    expect(bkk!.province).toBe("กรุงเทพมหานคร");
    expect(bkk!.region).toBe("ภาคกลาง");
    expect("directory" in (bkk as unknown as Record<string, unknown>)).toBe(
      false,
    );
  });
});

describe("haversineKm & stationsToCsv", () => {
  it("computes approximate distance between Bangkok and Chiang Mai", () => {
    const dist = haversineKm(
      { lat: 13.7563, lng: 100.5018 },
      { lat: 18.7883, lng: 98.9853 },
    );
    expect(dist).toBeGreaterThan(560);
    expect(dist).toBeLessThan(610);
  });

  it("exports UTF-8 BOM CSV with escaped values", () => {
    const stations = parseSheetValues(MOCK_SHEET_VALUES).slice(0, 2);
    const csv = stationsToCsv(stations);
    expect(csv.startsWith("\uFEFFCallsign,Keeper,Province")).toBe(true);
    expect(csv).toContain("E25BA");
    expect(csv).toContain("เชียงราย");
  });
});
