export interface GatewayFrequencyOption {
  value: string;
  channel: string;
  mode: "Digital" | "Analog";
}

export const AR01_FREQUENCY_OPTIONS: GatewayFrequencyOption[] = [
  { value: "145.5500 MHz (V74 Digital)", channel: "V74", mode: "Digital" },
  { value: "145.5625 MHz (V75 Digital)", channel: "V75", mode: "Digital" },
  { value: "145.5750 MHz (V76 Digital)", channel: "V76", mode: "Digital" },
  { value: "145.5875 MHz (V77 Digital)", channel: "V77", mode: "Digital" },
  { value: "145.6000 MHz (V78 Digital)", channel: "V78", mode: "Digital" },
  { value: "145.7375 MHz (V79 Analog)", channel: "V79", mode: "Analog" },
  { value: "145.7500 MHz (V80 Analog)", channel: "V80", mode: "Analog" },
  { value: "145.7625 MHz (V81 Analog)", channel: "V81", mode: "Analog" },
  { value: "145.7750 MHz (V82 Analog)", channel: "V82", mode: "Analog" },
  { value: "145.7875 MHz (V83 Analog)", channel: "V83", mode: "Analog" },
  { value: "146.2125 MHz (V84 Digital)", channel: "V84", mode: "Digital" },
  { value: "146.2250 MHz (V85 Digital)", channel: "V85", mode: "Digital" },
  { value: "146.2375 MHz (V86 Digital)", channel: "V86", mode: "Digital" },
  { value: "146.2500 MHz (V87 Analog)", channel: "V87", mode: "Analog" },
  { value: "146.2625 MHz (V88 Analog)", channel: "V88", mode: "Analog" },
  { value: "146.2750 MHz (V89 Analog)", channel: "V89", mode: "Analog" },
];

export const AR01_DIGITAL_FREQUENCIES = AR01_FREQUENCY_OPTIONS.filter(
  (f) => f.mode === "Digital",
);

export const AR01_ANALOG_FREQUENCIES = AR01_FREQUENCY_OPTIONS.filter(
  (f) => f.mode === "Analog",
);

export const AR01_CTCSS_TONE_OPTIONS: readonly string[] = [
  "67.0 Hz",
  "71.9 Hz",
  "77.0 Hz",
  "82.5 Hz",
  "88.5 Hz",
  "94.8 Hz",
  "103.5 Hz",
  "110.9 Hz",
  "118.8 Hz",
];

export function isValidCtcssTone(value: string): boolean {
  const clean = value.trim();
  if (!clean) return true;
  return AR01_CTCSS_TONE_OPTIONS.includes(clean);
}
