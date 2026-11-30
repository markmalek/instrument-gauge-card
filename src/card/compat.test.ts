// Every config that was valid in 1.0.0 must draw as 1.0.0 drew it. The drawings were
// written to test/fixtures/v1.0.0.json from the 1.0.0 code, before anything was added:
//
//   WRITE_V1=1 node --import tsx --test src/card/compat.test.ts
//
// Do not run that again: the file is the record of the old release.

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { parseConfig, type RawConfig } from "./config";
import { buildModel, type HaState } from "./model";
import { renderCard } from "./render";

const FIXTURE = new URL("../../test/fixtures/v1.0.0.json", import.meta.url);

const st = (state: string, attributes: Record<string, unknown> = {}): HaState => ({
  state,
  attributes,
});
const STATES: Record<string, HaState> = {
  "sensor.fc": st("5.95", {
    min: "2",
    max: "4",
    unit_of_measurement: "ppm",
    friendly_name: "Free Chlorine",
  }),
  "sensor.ph": st("7.4", { friendly_name: "pH" }),
  "sensor.temp": st("24.6", { unit_of_measurement: "°C", friendly_name: "Greenhouse" }),
  "sensor.humidity": st("62", { unit_of_measurement: "%", friendly_name: "Humidity" }),
  "sensor.co2": st("640", { unit_of_measurement: "ppm", friendly_name: "CO₂" }),
  "sensor.gone": st("unavailable", { friendly_name: "Roof probe" }),
  "binary_sensor.vent": st("on", { friendly_name: "Roof vent", modes: ["auto", "eco_mode"] }),
  "input_datetime.test": st("2026-11-18 09:21:00", { friendly_name: "Last test" }),
};

const ZONES = [
  { to: 15, tone: "bad", label: "Cold" },
  { to: 28, tone: "ok", label: "Growing" },
  { to: 33, tone: "warn", label: "Warm" },
  { tone: "bad", label: "Hot" },
] as const;
const zones = () => ZONES.map((z) => ({ ...z }));

const CASES: Record<string, RawConfig> = {
  ring: { entity: "sensor.ph" },
  "ring-band": { entity: "sensor.fc", name: "Free chlorine", band: { min: 2, max: 4 } },
  "ring-band-attributes": { entity: "sensor.fc", band: "attributes" },
  "ring-zones": { entity: "sensor.temp", min: 5, max: 40, zones: zones() },
  "ring-group": {
    name: "Growing conditions",
    entities: [
      { entity: "sensor.humidity", band: { min: 50, max: 75 } },
      { entity: "sensor.co2", min: 300, max: 1500, band: { min: 400, max: 600 } },
      { entity: "sensor.gone", band: { min: 1, max: 2 } },
    ],
  },
  "ring-group-columns": {
    columns: 2,
    entities: ["sensor.humidity", "sensor.co2", "sensor.temp"],
    band: { min: 50, max: 75 },
  },
  "semicircle-zones": {
    mode: "semicircle",
    name: "Greenhouse",
    scope: "Air",
    entity: "sensor.temp",
    min: 5,
    max: 40,
    decimals: 1,
    zones: zones(),
  },
  "semicircle-band": { mode: "semicircle", entity: "sensor.fc", band: { min: 2, max: 4 } },
  "semicircle-plain": { mode: "semicircle", entity: "sensor.humidity" },
  "semicircle-gone": { mode: "semicircle", entity: "sensor.gone", zones: zones() },
  "compare-band": {
    mode: "compare",
    name: "Thermometers",
    scope: "Two probes",
    min: 10,
    max: 35,
    decimals: 1,
    band: { min: 18, max: 28 },
    entities: [
      { entity: "sensor.temp", name: "Bench" },
      { entity: "sensor.humidity", name: "Door", color: "#2dd4bf" },
    ],
  },
  "compare-zones": {
    mode: "compare",
    min: 5,
    max: 40,
    zones: zones(),
    entities: ["sensor.temp", "sensor.humidity", "sensor.gone"],
  },
  "compare-one": { mode: "compare", entity: "sensor.temp", band: { min: 18, max: 28 } },
  rows: {
    entity: "sensor.temp",
    rows: [
      { entity: "sensor.humidity", name: "Humidity" },
      {
        entity: "binary_sensor.vent",
        name: "Roof vent",
        map: { on: "Open", off: "Closed" },
        tones: { on: "ok" },
      },
      { entity: "binary_sensor.vent", name: "Modes", attribute: "modes" },
      { entity: "input_datetime.test", format: "date" },
      "sensor.gone",
    ],
  },
  footer: { entity: "sensor.fc", band: { min: 2, max: 4 }, footer: "Refilled by rain" },
  "show-zones-off": {
    mode: "semicircle",
    entity: "sensor.temp",
    min: 5,
    max: 40,
    zones: zones(),
    show_zones: false,
  },
  "tap-none": { entity: "sensor.temp", rows: ["sensor.humidity"], tap_action: { action: "none" } },
  labels: {
    entity: "sensor.fc",
    band: { min: 2, max: 4 },
    labels: { high: "Hoch", target_range: "Zielbereich" },
  },
  "zone-color": {
    mode: "compare",
    entity: "sensor.temp",
    min: 5,
    max: 40,
    zones: [
      { to: 18, tone: "neutral", label: "Cold", color: "#38bdf8" },
      { to: 24, tone: "ok", label: "Comfortable" },
      { tone: "warn", label: "Warm", color: "var(--orange-color)" },
    ],
  },
};

const draw = (raw: RawConfig) => {
  const config = parseConfig(raw);
  return renderCard(buildModel(config, STATES, "en-US"), config.labels, config.columns);
};

if (process.env.WRITE_V1) {
  const drawn = Object.fromEntries(Object.entries(CASES).map(([name, raw]) => [name, draw(raw)]));
  writeFileSync(FIXTURE, `${JSON.stringify(drawn, null, 2)}\n`);
}

const recorded = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<string, string>;

test("the record of 1.0.0 holds a drawing for every case", () => {
  assert.deepEqual(Object.keys(recorded).sort(), Object.keys(CASES).sort());
});

for (const [name, raw] of Object.entries(CASES)) {
  test(`a 1.0.0 config draws as it did: ${name}`, () => {
    assert.equal(draw(raw), recorded[name]);
  });
}
