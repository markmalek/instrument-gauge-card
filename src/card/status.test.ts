import assert from "node:assert/strict";
import { test } from "node:test";
import type { Band, Scale } from "./scale";
import {
  bandStatus,
  bandZoneIndex,
  bandZones,
  DEFAULT_LABELS,
  pillFor,
  resolveZones,
  type ShownTone,
  type Status,
  worstTone,
  zoneStatus,
} from "./status";

const L = DEFAULT_LABELS;

test("a band gives low, high, near limit and in range", () => {
  const s = (v: number, band: Band, scale: Scale) => bandStatus(v, band, scale, 0.1, L);
  assert.deepEqual(s(5.95, { min: 2, max: 4 }, { min: 0, max: 9 }), {
    tone: "bad",
    symbol: "▲",
    label: "High",
  });
  assert.deepEqual(s(180, { min: 200, max: 400 }, { min: 0, max: 600 }), {
    tone: "bad",
    symbol: "▼",
    label: "Low",
  });
  assert.deepEqual(s(33, { min: 30, max: 100 }, { min: 0, max: 120 }), {
    tone: "warn",
    symbol: "◆",
    label: "Near limit",
  });
  assert.deepEqual(s(98, { min: 80, max: 120 }, { min: 40, max: 160 }), {
    tone: "ok",
    symbol: "●",
    label: "In range",
  });
});

test("a band edge at the end of the scale is not a limit", () => {
  const band = { min: 0, max: 0.3 };
  assert.equal(bandStatus(0, band, { min: 0, max: 0.6 }, 0.1, L).label, "In range");
  assert.equal(bandStatus(0.29, band, { min: 0, max: 0.6 }, 0.1, L).label, "Near limit");
  assert.equal(
    bandStatus(281, { min: 0, max: 300 }, { min: 0, max: 600 }, 0.1, L).label,
    "Near limit",
  );
});

test("a value on a band's edge is inside it", () => {
  assert.equal(bandStatus(4, { min: 2, max: 4 }, { min: 0, max: 9 }, 0, L).label, "In range");
});

test("zones take their start from the zone before and their end from the scale", () => {
  const zones = resolveZones(
    [
      { to: -0.3, tone: "bad", label: "Corrosive" },
      { to: 0.3, tone: "ok", label: "Balanced" },
      { tone: "warn", label: "Scaling" },
    ],
    { min: -1, max: 1 },
  );
  assert.deepEqual(
    zones.map((z) => [z.from, z.to]),
    [
      [-1, -0.3],
      [-0.3, 0.3],
      [0.3, 1],
    ],
  );
  assert.deepEqual(zoneStatus(-0.1, zones), { tone: "ok", symbol: "●", label: "Balanced" });
  assert.deepEqual(zoneStatus(-0.5, zones), { tone: "bad", symbol: "▼", label: "Corrosive" });
  assert.deepEqual(zoneStatus(0.9, zones), { tone: "warn", symbol: "◆", label: "Scaling" });
  assert.deepEqual(zoneStatus(5, zones), { tone: "warn", symbol: "◆", label: "Scaling" });
});

test("a bad zone above the good ones points up, and one with no good zone is a square", () => {
  const up = resolveZones(
    [
      { to: 50, tone: "ok", label: "Fine" },
      { tone: "bad", label: "Hot" },
    ],
    { min: 0, max: 100 },
  );
  assert.equal(zoneStatus(80, up).symbol, "▲");
  const none = resolveZones([{ tone: "bad", label: "Fault" }], { min: 0, max: 100 });
  assert.equal(zoneStatus(10, none).symbol, "■");
});

test("a band alone makes low, in range and high zones, without an empty side", () => {
  assert.deepEqual(
    bandZones({ min: 2, max: 4 }, { min: 0, max: 9 }, L).map((z) => [
      z.from,
      z.to,
      z.tone,
      z.label,
    ]),
    [
      [0, 2, "bad", "Low"],
      [2, 4, "ok", "In range"],
      [4, 9, "bad", "High"],
    ],
  );
  assert.equal(bandZones({ min: 0, max: 0.3 }, { min: 0, max: 0.6 }, L).length, 2);
});

test("the worst tone wins", () => {
  assert.equal(worstTone(["ok", "warn", "neutral"]), "warn");
  assert.equal(worstTone(["ok", "bad", "warn"]), "bad");
  assert.equal(worstTone([]), "neutral");
  // A sensor with no reading outranks the ones that are fine, and no more.
  assert.equal(worstTone(["ok", "off", "neutral"]), "off");
  assert.equal(worstTone(["off", "warn"]), "warn");
});

test("a zone edge outside the scale still decides the status", () => {
  const above = resolveZones(
    [
      { to: 50, tone: "ok", label: "Fine" },
      { to: 150, tone: "warn", label: "Warm" },
      { tone: "bad", label: "Hot" },
    ],
    { min: 0, max: 100 },
  );
  assert.equal(zoneStatus(100.5, above).label, "Warm");
  assert.equal(zoneStatus(120, above).label, "Warm");
  assert.equal(zoneStatus(200, above).label, "Hot");
  const below = resolveZones(
    [
      { to: -10, tone: "bad", label: "Frozen" },
      { to: 50, tone: "ok", label: "Fine" },
      { tone: "warn", label: "Warm" },
    ],
    { min: 0, max: 100 },
  );
  assert.equal(zoneStatus(0, below).label, "Fine");
  assert.equal(zoneStatus(-5, below).label, "Fine");
  assert.deepEqual(zoneStatus(-20, below), { tone: "bad", symbol: "▼", label: "Frozen" });
  // The drawing stays inside the scale.
  assert.deepEqual(
    above.map((z) => [z.from, z.to]),
    [
      [0, 50],
      [50, 100],
      [100, 100],
    ],
  );
  assert.deepEqual(
    below.map((z) => [z.from, z.to]),
    [
      [0, 0],
      [0, 50],
      [50, 100],
    ],
  );
});

test("a value on a band's edge lights the in-range zone", () => {
  const band = { min: 2, max: 4 };
  const zones = bandZones(band, { min: 0, max: 9 }, L);
  assert.equal(bandZoneIndex(2, band, zones), 1);
  assert.equal(bandZoneIndex(4, band, zones), 1);
  assert.equal(bandZoneIndex(1.9, band, zones), 0);
  assert.equal(bandZoneIndex(4.1, band, zones), 2);
  // A band that starts with the scale has no low zone to light.
  const fromZero = { min: 0, max: 0.3 };
  const two = bandZones(fromZero, { min: 0, max: 0.6 }, L);
  assert.equal(bandZoneIndex(0, fromZero, two), 0);
  assert.equal(bandZoneIndex(0.5, fromZero, two), 1);
  assert.equal(bandZoneIndex(-1, fromZero, two), -1);
});

test("a zone keeps the color the config gave it, and has none otherwise", () => {
  const zones = resolveZones(
    [
      { to: 30, tone: "ok", label: "Dry", color: "#2dd4bf" },
      { tone: "warn", label: "Damp" },
    ],
    { min: 0, max: 60 },
  );
  assert.equal(zones[0].color, "#2dd4bf");
  assert.equal("color" in zones[1], false);
});

const PLANT_ZONES = resolveZones(
  [
    { to: 30, tone: "bad", label: "Needs water" },
    { to: 60, tone: "ok", label: "Ideal" },
    { tone: "info", label: "Let dry" },
  ],
  { min: 0, max: 100 },
);

test("an info zone has its own symbol", () => {
  assert.deepEqual(zoneStatus(70, PLANT_ZONES), { tone: "info", symbol: "◇", label: "Let dry" });
});

test("info ranks above ok and below a sensor with no reading", () => {
  assert.equal(worstTone(["ok", "info"]), "info");
  assert.equal(worstTone(["info", "off"]), "off");
  assert.equal(worstTone(["info", "warn"]), "warn");
});

const s = (tone: ShownTone, symbol: string, label = "x"): { status: Status } => ({
  status: { tone, symbol, label },
});

test("one reading's pill is its own status", () => {
  assert.deepEqual(pillFor([s("info", "◇", "Let dry")], DEFAULT_LABELS), {
    tone: "info",
    symbol: "◇",
    label: "Let dry",
  });
  assert.equal(pillFor([{}], DEFAULT_LABELS), undefined);
  // A zone with no word and no symbol has nothing to say.
  assert.equal(pillFor([s("neutral", "", "")], DEFAULT_LABELS), undefined);
  assert.equal(pillFor([], DEFAULT_LABELS), undefined);
});

test("several readings' pill is the card's overall status, worst first", () => {
  const pill = (...readings: { status?: Status }[]) => pillFor(readings, DEFAULT_LABELS);
  assert.deepEqual(pill(s("bad", "▼"), s("bad", "▼"), s("ok", "●"), s("warn", "◆")), {
    tone: "bad",
    symbol: "▼",
    label: "2 out of range",
  });
  assert.equal(pill(s("bad", "▼"), s("bad", "▲"))?.symbol, "■");
  assert.deepEqual(pill(s("warn", "◆"), s("ok", "●"), s("off", "○")), {
    tone: "warn",
    symbol: "◆",
    label: "1 near limit",
  });
  assert.deepEqual(pill(s("ok", "●"), s("off", "○"), s("info", "◇")), {
    tone: "off",
    symbol: "○",
    label: "Unavailable",
  });
  assert.deepEqual(pill(s("ok", "●"), s("info", "◇", "Let dry")), {
    tone: "info",
    symbol: "◇",
    label: "Let dry",
  });
  assert.deepEqual(pill(s("ok", "●"), {}), { tone: "ok", symbol: "●", label: "In range" });
  assert.equal(pill({}, {}), undefined);
  assert.equal(pill(s("neutral", "", "Cold"), {}), undefined);
});
