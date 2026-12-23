import { describe, expect, it } from "vitest";
import {
  evaluateFrequencyCoordination,
  type ExistingStationRef,
} from "@/domain/frequency-coordination";

const EXISTING: ExistingStationRef[] = [
  {
    callsign: "HS0AC-L",
    province: "กรุงเทพมหานคร",
    frequencyMhz: 145.75, // V80 Analog
    latitude: 13.7563,
    longitude: 100.5018,
    source: "sheet",
    status: "Operation",
  },
  {
    callsign: "E21BKK",
    province: "นนทบุรี",
    frequencyMhz: 145.7625, // V81 Analog (adjacent to V80 & V82)
    latitude: 13.81,
    longitude: 100.51,
    source: "sheet",
    status: "Operation",
  },
];

describe("Frequency Coordination Evaluator", () => {
  it("flags co-channel conflict (<80km), adjacent caution (<15km), and ranks safest channel first", () => {
    const result = evaluateFrequencyCoordination({
      latitude: 13.76,
      longitude: 100.51,
      stationType: "echolink", // Analog -> 8 Analog channels
      existingStations: EXISTING,
      coChannelMinKm: 80,
      adjacentChannelMinKm: 15,
    });

    expect(result.evaluations).toHaveLength(8);
    // V80 (145.7500) and V81 (145.7625) must be conflicts
    const v80 = result.evaluations.find((e) => e.option.channel === "V80");
    const v81 = result.evaluations.find((e) => e.option.channel === "V81");
    expect(v80?.verdict).toBe("conflict");
    expect(v81?.verdict).toBe("conflict");

    // V79 (145.7375, adjacent to V80) and V82 (145.7750, adjacent to V81) must be caution
    const v79 = result.evaluations.find((e) => e.option.channel === "V79");
    const v82 = result.evaluations.find((e) => e.option.channel === "V82");
    expect(v79?.verdict).toBe("caution");
    expect(v82?.verdict).toBe("caution");

    // Top-ranked channel must be recommended (e.g. V83, V87, V88, or V89)
    expect(result.evaluations[0].verdict).toBe("recommended");
  });

  it("returns 8 Digital channels for DMR/D-STAR/WIRES and 16 for RF Repeater Link", () => {
    const dmr = evaluateFrequencyCoordination({
      latitude: 18.7883,
      longitude: 98.9853,
      stationType: "dmr",
      existingStations: EXISTING,
    });
    expect(dmr.evaluations).toHaveLength(8);
    expect(dmr.evaluations.every((e) => e.option.mode === "Digital")).toBe(true);

    const rep = evaluateFrequencyCoordination({
      latitude: 18.7883,
      longitude: 98.9853,
      stationType: "rf_repeater_link",
      existingStations: EXISTING,
    });
    expect(rep.evaluations).toHaveLength(16);
  });
});
