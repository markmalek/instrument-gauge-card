import assert from "node:assert/strict";
import { test } from "node:test";
import { parseConfig, type RawConfig, type RowConfig } from "./config";
import { buildModel, type HaState } from "./model";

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
  "sensor.cu": st("0.0", { min: "0", max: "0.3", unit_of_measurement: "ppm" }),
  "sensor.ph": st("8.0", { unit_of_measurement: "" }),
  "sensor.lab": st("3047.0", { unit_of_measurement: "ppm" }),
  "sensor.cell": st("3419", { unit_of_measurement: "ppm" }),
  "sensor.gone": st("unavailable"),
  "binary_sensor.alert": st("on", { alert_messages: ["CELL_TEMP_SCALEBACK"] }),
  "binary_sensor.gen": st("off"),
  "sensor.batt": st("1.1", { unit_of_measurement: "V" }),
  "sensor.soil": st("37", { unit_of_measurement: "%", friendly_name: "Monstera" }),
  "sensor.dry": st("12", { unit_of_measurement: "%" }),
  "sensor.over": st("120", { unit_of_measurement: "%" }),
  "image.plant": st("2026-11-29T00:00:00", {
    entity_picture: "/api/image_proxy/image.plant?token=abc",
  }),
  "image.none": st("unknown"),
  "sun.sun": st("below_horizon"),
  "switch.lamp": st("on"),
  "sensor.batt_ok": st("1.6", { unit_of_measurement: "V" }),
};
const model = (raw: RawConfig) => buildModel(parseConfig(raw), STATES, "en-US");

test("band: attributes reads numeric strings and gives a status", () => {
  const m = model({ entity: "sensor.fc", min: 0, max: 9, band: "attributes" });
  const r = m.readings[0];
  assert.deepEqual(r.band, { min: 2, max: 4 });
  assert.equal(r.text, "5.95");
  assert.equal(r.unit, "ppm");
  assert.equal(r.name, "Free Chlorine");
  assert.deepEqual(r.status, { tone: "bad", symbol: "▲", label: "High" });
  assert.equal(m.tone, "bad");
  assert.equal(m.legend, true);
  assert.ok(Math.abs((r.t ?? 0) - 5.95 / 9) < 1e-9);
});

test("attributes that are missing mean no band, a 0 to 100 scale and no status", () => {
  const r = model({ entity: "sensor.ph", band: "attributes" }).readings[0];
  assert.equal(r.band, undefined);
  assert.deepEqual(r.scale, { min: 0, max: 100 });
  assert.equal(r.status, undefined);
});

test("a band with no scale gets one around it", () => {
  const r = model({ entity: "sensor.cu", band: "attributes" }).readings[0];
  assert.deepEqual(r.scale, { min: 0, max: 0.45 });
  assert.equal(r.status?.label, "In range");
});

test("an unavailable sensor is a dash and gray, never NaN", () => {
  const m = model({ entity: "sensor.gone", min: 0, max: 9, band: { min: 2, max: 4 } });
  const r = m.readings[0];
  assert.equal(r.value, null);
  assert.equal(r.t, null);
  assert.equal(r.text, "—");
  assert.deepEqual(r.status, { tone: "off", symbol: "○", label: "Unavailable" });
  // Gray, and still not a healthy card: the header's dot follows it.
  assert.equal(m.tone, "off");
  assert.equal(JSON.stringify(m).includes("NaN"), false);
  assert.equal(model({ entity: "sensor.not_there" }).readings[0].text, "—");
});

test("zones win over a band, and a ring group counts what is out of range", () => {
  const m = model({
    mode: "ring",
    min: 0,
    max: 9,
    entities: [
      { entity: "sensor.fc", band: "attributes" },
      { entity: "sensor.cu", max: 0.6, band: "attributes" },
      {
        entity: "sensor.ph",
        min: 6.8,
        max: 8.4,
        band: { min: 7.2, max: 7.8 },
        zones: [
          { to: 7.8, tone: "ok", label: "Fine" },
          { tone: "bad", label: "Alkaline" },
        ],
      },
    ],
  });
  assert.equal(m.readings[2].status?.label, "Alkaline");
  assert.equal(m.scope, "2 out of range");
  assert.equal(model({ mode: "ring", entities: ["sensor.ph", "sensor.lab"] }).scope, undefined);
  assert.equal(model({ entity: "sensor.fc", scope: "Lab test" }).scope, "Lab test");
});

test("a compare card gives the difference from the first marker", () => {
  const m = model({
    mode: "compare",
    min: 2000,
    max: 4000,
    band: { min: 2500, max: 3500 },
    entities: [
      { entity: "sensor.lab", name: "Lab test" },
      { entity: "sensor.cell", name: "Cell average" },
      "sensor.gone",
    ],
  });
  assert.equal(m.readings[0].text, "3,047");
  assert.deepEqual(m.deltas, [undefined, "+372 vs Lab test", undefined]);
  assert.equal(m.readings[1].status?.label, "Near limit");
});

test("rows show numbers, mapped states and attributes, with a tone", () => {
  const m = model({
    entity: "sensor.fc",
    rows: [
      { entity: "sensor.ph", name: "pH", decimals: 1 },
      { entity: "binary_sensor.gen", name: "Chlorinator", map: { on: "Generating", off: "Idle" } },
      {
        entity: "binary_sensor.alert",
        name: "Alert",
        attribute: "alert_messages",
        tones: { on: "warn" },
      },
      { entity: "sensor.lab" },
      { entity: "binary_sensor.gen", attribute: "nothing" },
    ],
  });
  assert.deepEqual(m.rows[0], {
    entity: "sensor.ph",
    name: "pH",
    text: "8.0",
    tone: "neutral",
    symbol: "",
  });
  assert.equal(m.rows[1].text, "Idle");
  assert.deepEqual(m.rows[2], {
    entity: "binary_sensor.alert",
    name: "Alert",
    text: "Cell temp scaleback",
    tone: "warn",
    symbol: "◆",
  });
  assert.equal(m.rows[3].text, "3,047 ppm");
  assert.equal(m.rows[4].text, "—");
});

test("a compare card puts every marker on one scale and one band", () => {
  const states: Record<string, HaState> = {
    "sensor.lab": st("3047", { min: "2500", max: "3500" }),
    "sensor.cell": st("3900"),
  };
  const compare = (entities: string[]) =>
    buildModel(parseConfig({ mode: "compare", band: "attributes", entities }), states, "en-US");
  const m = compare(["sensor.lab", "sensor.cell"]);
  assert.deepEqual(
    m.readings.map((r) => r.scale),
    [
      { min: 2000, max: 4000 },
      { min: 2000, max: 4000 },
    ],
  );
  assert.deepEqual(m.readings[1].band, { min: 2500, max: 3500 });
  assert.equal(m.readings[1].status?.label, "High");
  assert.equal(m.tone, "bad");
  // The first entity that has a band supplies it, wherever it is in the list.
  assert.deepEqual(compare(["sensor.cell", "sensor.lab"]).readings[0].band, {
    min: 2500,
    max: 3500,
  });
});

test("a row's map and tones match only the states they list", () => {
  // `constructor` and `toString` are on every object; a lookup must not find them.
  for (const state of ["constructor", "toString", "__proto__"]) {
    const states: Record<string, HaState> = { "sensor.a": st("1"), "sensor.odd": st(state) };
    const m = buildModel(
      parseConfig({
        entity: "sensor.a",
        rows: [{ entity: "sensor.odd", name: "Odd", map: { on: "On" }, tones: { on: "warn" } }],
      }),
      states,
      "en-US",
    );
    assert.equal(typeof m.rows[0].text, "string", state);
    assert.equal(m.rows[0].tone, "neutral", state);
    assert.equal(m.rows[0].symbol, "", state);
  }
});

test("a name or a label is placed as written, whatever characters it holds", () => {
  const states: Record<string, HaState> = { "sensor.a": st("10"), "sensor.b": st("14") };
  // `$&` and `$'` mean something to String.replace; in a name they are just text.
  const name = "Cost $& more $' x";
  const compare = buildModel(
    parseConfig({
      mode: "compare",
      entities: [{ entity: "sensor.a", name }, "sensor.b"],
    }),
    states,
    "en-US",
  );
  assert.equal(compare.deltas[1], `+4 vs ${name}`);

  const group = buildModel(
    parseConfig({
      mode: "ring",
      band: { min: 0, max: 5 },
      entities: ["sensor.a", "sensor.b"],
      labels: { out_of_range: "{n} of {n}" },
    }),
    states,
    "en-US",
  );
  assert.equal(group.scope, "2 of 2");
});

test("a row with a format shows its state or attribute as a date", () => {
  // Not UTC, as a reader's browser is: the wall clock must not move with the zone.
  process.env.TZ = "Pacific/Kiritimati";
  const states: Record<string, HaState> = {
    ...STATES,
    "input_datetime.tested": st("2026-11-12 09:21:37", { friendly_name: "Last Water Test" }),
    "sensor.report": st("ok", { tested: "2026-11-12 09:21:37" }),
  };
  const m = buildModel(
    parseConfig({
      entity: "sensor.fc",
      rows: [
        { entity: "input_datetime.tested", name: "Last lab test", format: "date" },
        { entity: "input_datetime.tested", format: "datetime" },
        { entity: "sensor.report", attribute: "tested", format: "date" },
        { entity: "input_datetime.tested" },
      ],
    }),
    states,
    "en-US",
  );
  assert.deepEqual(m.rows[0], {
    entity: "input_datetime.tested",
    name: "Last lab test",
    text: "Nov 12, 2026",
    tone: "neutral",
    symbol: "",
  });
  assert.equal(m.rows[1].text.replace(/\s/g, " "), "Nov 12, 2026, 9:21 AM");
  assert.equal(m.rows[2].text, "Nov 12, 2026");
  // With no format the state is shown as it always was.
  assert.equal(m.rows[3].text, "2026-11-12 09:21:37");
});

test("a row with a format shows what is not a date as it would without one", () => {
  const m = model({
    entity: "sensor.fc",
    rows: [
      { entity: "sensor.gone", format: "date" },
      { entity: "sensor.lab", format: "date" },
      { entity: "sensor.missing", format: "date" },
      { entity: "binary_sensor.gen", format: "date", map: { off: "Idle" } },
      { entity: "binary_sensor.gen", attribute: "nothing", format: "date" },
    ],
  });
  assert.equal(m.rows[0].text, "Unavailable");
  assert.equal(m.rows[1].text, "3,047 ppm");
  assert.equal(m.rows[2].text, "—");
  assert.equal(m.rows[3].text, "Idle");
  assert.equal(m.rows[4].text, "—");
});

test("zones left off the scale still give the status, and the band is drawn again", () => {
  const raw: RawConfig = {
    mode: "compare",
    min: 2000,
    max: 4000,
    band: { min: 2500, max: 3500 },
    zones: [
      { to: 3200, tone: "ok", label: "Fine" },
      { tone: "warn", label: "Salty" },
    ],
    entities: ["sensor.lab", "sensor.cell"],
  };
  const shown = model(raw);
  assert.equal(shown.readings[0].zones?.length, 2);
  assert.equal(shown.readings[1].status?.label, "Salty");
  assert.equal(shown.legend, false);

  const hidden = model({ ...raw, show_zones: false });
  assert.equal(hidden.readings[0].zones, undefined);
  assert.equal(hidden.readings[0].status?.label, "Fine");
  assert.equal(hidden.readings[1].status?.label, "Salty");
  assert.deepEqual(hidden.readings[0].band, { min: 2500, max: 3500 });
  assert.equal(hidden.legend, true);
});

const BATTERY: RowConfig = {
  entity: "sensor.batt",
  name: "Battery",
  decimals: 1,
  zones: [{ to: 1.1, tone: "warn", label: "Low" }, { tone: "neutral" }],
};

test("a row takes its tone and word from the zone that holds its value", () => {
  assert.deepEqual(model({ entity: "sensor.ph", rows: [BATTERY] }).rows[0], {
    entity: "sensor.batt",
    name: "Battery",
    text: "1.1 V",
    tone: "warn",
    symbol: "◆",
    label: "Low",
  });
});

test("a row past its last edge is in the last zone, which may have no word", () => {
  const row = model({ entity: "sensor.ph", rows: [{ ...BATTERY, entity: "sensor.batt_ok" }] })
    .rows[0];
  assert.equal(row.tone, "neutral");
  assert.equal(row.label, undefined);
  assert.equal(row.text, "1.6 V");
});

test("a row whose state is not a number ignores its zones", () => {
  const row = model({ entity: "sensor.ph", rows: [{ ...BATTERY, entity: "sensor.gone" }] }).rows[0];
  assert.equal(row.tone, "neutral");
  assert.equal(row.label, undefined);
  assert.equal(row.text, "Unavailable");
});

test("a row's tones win over its zones for a state they name", () => {
  const row = model({ entity: "sensor.ph", rows: [{ ...BATTERY, tones: { "1.1": "bad" } }] })
    .rows[0];
  assert.equal(row.tone, "bad");
  assert.equal(row.label, undefined);
});

test("a row placed in the footer says so", () => {
  const m = model({ entity: "sensor.ph", rows: [{ ...BATTERY, place: "footer" }] });
  assert.equal(m.rows[0].place, "footer");
});

const PLANT_ZONES: RawConfig["zones"] = [
  { to: 30, tone: "bad", label: "Needs water" },
  { to: 60, tone: "ok", label: "Ideal" },
  { tone: "info", label: "Let dry" },
];

test("{target} in the footer is the first reading's target, with its unit", () => {
  const footer = (extra: RawConfig) =>
    model({ entity: "sensor.soil", footer: "Ideal {target}", ...extra }).footer;
  assert.equal(footer({ min: 0, max: 100, zones: PLANT_ZONES }), "Ideal 30 – 60 %");
  assert.equal(footer({ band: { min: 18, max: 28 } }), "Ideal 18 – 28 %");
  // Zones win over a band, as everywhere on the card.
  assert.equal(
    footer({ band: { min: 18, max: 28 }, min: 0, max: 100, zones: PLANT_ZONES }),
    "Ideal 30 – 60 %",
  );
  // The zones still give the target when they are not drawn.
  assert.equal(
    footer({ min: 0, max: 100, zones: PLANT_ZONES, show_zones: false }),
    "Ideal 30 – 60 %",
  );
  // Several good zones: from the first one's start to the last one's end.
  assert.equal(
    footer({
      min: 0,
      max: 100,
      zones: [
        { to: 20, tone: "bad" },
        { to: 40, tone: "ok" },
        { to: 50, tone: "warn" },
        { to: 70, tone: "ok" },
        { tone: "bad" },
      ],
    }),
    "Ideal 20 – 70 %",
  );
  assert.equal(footer({}), "Ideal");
  assert.equal(footer({ zones: [{ tone: "bad" }] }), "Ideal");
});

test("a footer with no {target} is written as it is", () => {
  assert.equal(
    model({ entity: "sensor.soil", footer: "Refilled {n} times" }).footer,
    "Refilled {n} times",
  );
});

const PLANT: RawConfig = {
  mode: "bar",
  name: "Monstera",
  entity: "sensor.soil",
  min: 0,
  max: 100,
  zones: PLANT_ZONES,
};
const pictured = (picture: unknown, failed?: Set<string>, extra: RawConfig = {}) =>
  buildModel(parseConfig({ ...PLANT, ...extra, picture } as RawConfig), STATES, "en-US", failed);

test("a picture comes from its entity, then its image, and has a shape", () => {
  assert.deepEqual(pictured("/local/p.jpg").picture, {
    src: "/local/p.jpg",
    ratio: 4 / 3,
    fit: "cover",
  });
  assert.equal(
    pictured({ entity: "image.plant", image: "/local/p.jpg" }).picture?.src,
    "/api/image_proxy/image.plant?token=abc",
  );
  assert.equal(
    pictured({ entity: "image.none", image: "/local/p.jpg" }).picture?.src,
    "/local/p.jpg",
  );
  assert.equal(
    pictured({ entity: "image.gone", image: "/local/p.jpg" }).picture?.src,
    "/local/p.jpg",
  );
  assert.deepEqual(pictured({ image: "/p.jpg", aspect_ratio: "3:4", fit: "contain" }).picture, {
    src: "/p.jpg",
    ratio: 3 / 4,
    fit: "contain",
  });
  // A wide card's picture is wide unless the config says otherwise.
  const wide = buildModel(
    parseConfig({ mode: "compare", entities: ["sensor.soil", "sensor.dry"], picture: "/p.jpg" }),
    STATES,
    "en-US",
  );
  assert.equal(wide.picture?.ratio, 21 / 9);
});

test("with no picture to show there is no picture and no pill", () => {
  const none = pictured({ entity: "image.none" });
  assert.equal(none.picture, undefined);
  assert.equal(none.pill, undefined);
  const failed = pictured("/local/p.jpg", new Set(["/local/p.jpg"]));
  assert.equal(failed.picture, undefined);
  assert.equal(failed.pill, undefined);
  // The entity's picture failed: the image stands in.
  assert.equal(
    pictured(
      { entity: "image.plant", image: "/local/p.jpg" },
      new Set(["/api/image_proxy/image.plant?token=abc"]),
    ).picture?.src,
    "/local/p.jpg",
  );
});

const RULES = {
  image: "/day.webp",
  rules: [
    { image: "/night-dry.webp", tone: "bad", entity: "sun.sun", state: "below_horizon" },
    { image: "/day-dry.webp", tone: "bad" },
    { image: "/night.webp", entity: "sun.sun", state: ["below_horizon", "dusk"] },
  ],
};

test("the first picture rule that matches wins, then the default", () => {
  assert.equal(pictured(RULES).picture?.src, "/night.webp");
  assert.equal(
    pictured(RULES, undefined, { entity: "sensor.dry" }).picture?.src,
    "/night-dry.webp",
  );
  const day = buildModel(
    parseConfig({ ...PLANT, picture: RULES } as RawConfig),
    { ...STATES, "sun.sun": st("above_horizon") },
    "en-US",
  );
  assert.equal(day.picture?.src, "/day.webp");
});

test("a rule whose picture failed gives way to the next that matches", () => {
  assert.equal(
    pictured(RULES, new Set(["/night-dry.webp"]), { entity: "sensor.dry" }).picture?.src,
    "/day-dry.webp",
  );
  assert.equal(
    pictured(RULES, new Set(["/night-dry.webp", "/day-dry.webp", "/night.webp"]), {
      entity: "sensor.dry",
    }).picture?.src,
    "/day.webp",
  );
});

test("a rule on a missing entity does not match; a bare on is the state on", () => {
  const missing = {
    image: "/day.webp",
    rules: [{ image: "/x.webp", entity: "sun.gone", state: "up" }],
  };
  assert.equal(pictured(missing).picture?.src, "/day.webp");
  const lit = {
    image: "/day.webp",
    rules: [{ image: "/lit.webp", entity: "switch.lamp", state: true }],
  };
  assert.equal(pictured(lit).picture?.src, "/lit.webp");
});

test("rules alone show a picture only while one matches", () => {
  const dry = { rules: [{ image: "/dry.webp", tone: "bad" }] };
  assert.equal(pictured(dry).picture, undefined);
  assert.equal(pictured(dry, undefined, { entity: "sensor.dry" }).picture?.src, "/dry.webp");
  // A plain gauge has no status, so a tone never matches on it.
  assert.equal(pictured(dry, undefined, { zones: undefined }).picture, undefined);
  // A sensor with no reading is the tone off.
  const off = { rules: [{ image: "/off.webp", tone: "off" }] };
  assert.equal(pictured(off, undefined, { entity: "sensor.gone" }).picture?.src, "/off.webp");
});

test("the pill is the reading's status, and status: false leaves it off", () => {
  assert.deepEqual(pictured("/local/p.jpg").pill, { tone: "ok", symbol: "●", label: "Ideal" });
  assert.deepEqual(pictured("/local/p.jpg", undefined, { entity: "sensor.gone" }).pill, {
    tone: "off",
    symbol: "○",
    label: "Unavailable",
  });
  assert.equal(pictured({ image: "/local/p.jpg", status: false }).pill, undefined);
  // A rule still reads the status when the pill is not drawn.
  assert.equal(
    pictured({ status: false, rules: [{ image: "/dry.webp", tone: "bad" }] }, undefined, {
      entity: "sensor.dry",
    }).picture?.src,
    "/dry.webp",
  );
});

test("a group with a picture counts in the pill, or in the scope when the pill is off", () => {
  const group = (picture: unknown, mode: "ring" | "compare" = "ring") =>
    buildModel(
      parseConfig({
        mode,
        entities: ["sensor.soil", "sensor.over"],
        min: 0,
        max: 100,
        zones: [{ to: 60, tone: "ok" }, { tone: "bad" }],
        picture,
      } as RawConfig),
      STATES,
      "en-US",
    );
  const on = group("/p.jpg");
  assert.deepEqual(on.pill, { tone: "bad", symbol: "▲", label: "1 out of range" });
  assert.equal(on.scope, undefined);
  assert.equal(group({ image: "/p.jpg", status: false }).scope, "1 out of range");
  assert.equal(group({ image: "/p.jpg", status: false }, "compare").scope, "1 out of range");
  // Without a picture a ring group keeps its count in the header, as in 1.0.0.
  assert.equal(group(undefined).scope, "1 out of range");
  assert.equal(group(undefined, "compare").scope, undefined);
});

test("a rule matches one reading's tone even when its zone has no word", () => {
  // A neutral zone with no label has nothing for the pill to say, but it is the status.
  const quiet = pictured(
    { image: "/day.webp", rules: [{ image: "/quiet.webp", tone: "neutral" }] },
    undefined,
    { zones: [{ to: 20, tone: "warn" }, { tone: "neutral" }] },
  );
  assert.equal(quiet.picture?.src, "/quiet.webp");
  assert.equal(quiet.pill, undefined);
});
