import assert from "node:assert/strict";
import { test } from "node:test";
import { parseConfig, type RawConfig, type RowConfig } from "./config";
import { buildModel, type HaState } from "./model";
import { renderCard } from "./render";
import { DEFAULT_LABELS } from "./status";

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
  "sensor.lsi": st("-0.10"),
  "sensor.gone": st("unavailable"),
  "sensor.two": st("2"),
  "sensor.tiny1": st("0.002"),
  "sensor.tiny2": st("0.003"),
  "sensor.batt": st("1.1", { unit_of_measurement: "V" }),
  "sensor.soil": st("37", { unit_of_measurement: "%", friendly_name: "Monstera" }),
  "sensor.over": st("120", { unit_of_measurement: "%" }),
  "sensor.batt_ok": st("1.6", { unit_of_measurement: "V" }),
};
const render = (raw: RawConfig) =>
  renderCard(buildModel(parseConfig(raw), STATES, "en-US"), DEFAULT_LABELS);
const count = (html: string, needle: string) => html.split(needle).length - 1;

test("a semicircle draws its zones, lights the active one and points the needle", () => {
  const html = render({
    mode: "semicircle",
    entity: "sensor.lsi",
    name: "Water balance",
    scope: "LSI",
    min: -1,
    max: 1,
    decimals: 2,
    zones: [
      { to: -0.3, tone: "bad", label: "Corrosive" },
      { to: 0.3, tone: "ok", label: "Balanced" },
      { tone: "warn", label: "Scaling" },
    ],
  });
  assert.equal(count(html, 'class="gc-seg"'), 3);
  assert.match(html, /class="gc-seg" data-tone="ok" data-on="true"/);
  assert.match(html, /class="gc-needle"[^>]*x2="145\.0" y2="55\.2"/);
  assert.match(html, /class="gc-value">−0\.10</);
  assert.match(
    html,
    /class="gc-status" data-tone="ok"><span aria-hidden="true">●<\/span> Balanced</,
  );
  assert.match(html, /Corrosive · Balanced · Scaling/);
  assert.match(html, /role="img" aria-label="Water balance −0\.10, Balanced"/);
  for (const tick of ["−1", "−0.3", "+0.3", "+1"]) assert.ok(html.includes(`>${tick}<`), tick);
});

test("a ring draws the band, the arc to the value and a dot in the status tone", () => {
  const html = render({
    entity: "sensor.fc",
    name: "Free chlorine",
    min: 0,
    max: 9,
    band: "attributes",
  });
  assert.match(html, /class="gc-track" d="M31\.8,108\.2A54,54 0 1 1 108\.2,108\.2"/);
  assert.match(html, /class="gc-seg" data-tone="ok" d="M17\.8,56\.0A54,54 0 0 1 56\.0,17\.8"/);
  assert.match(html, /class="gc-arc" d="M31\.8,108\.2A54,54 0 0 1 107\.2,30\.8"/);
  assert.match(html, /class="gc-dotmark" data-tone="bad" cx="107\.2" cy="30\.8"/);
  assert.match(html, /class="gc-status" data-tone="bad"><span aria-hidden="true">▲<\/span> High</);
  assert.match(html, /class="gc-legend"/);
});

test("a value at the start of the scale draws a dot and no arc", () => {
  const html = render({ entity: "sensor.cu", min: 0, max: 0.6, band: "attributes" });
  assert.equal(count(html, 'class="gc-arc"'), 0);
  assert.match(html, /class="gc-dotmark" data-tone="ok" cx="31\.8" cy="108\.2"/);
});

test("a plain ring has no band, no status line and no legend", () => {
  const html = render({ entity: "sensor.ph" });
  assert.equal(count(html, 'class="gc-seg"'), 0);
  assert.equal(count(html, 'class="gc-status"'), 0);
  assert.equal(count(html, 'class="gc-legend"'), 0);
  assert.match(html, /class="gc-dotmark" data-tone="neutral"/);
});

test("an unavailable sensor draws the track and says so, with no NaN", () => {
  const html = render({
    mode: "ring",
    min: 0,
    max: 9,
    band: { min: 2, max: 4 },
    entities: ["sensor.gone", "sensor.fc"],
  });
  assert.equal(html.includes("NaN"), false);
  assert.match(html, /Unavailable/);
  assert.equal(count(html, 'class="gc-dotmark"'), 1);
  const semi = render({
    mode: "semicircle",
    entity: "sensor.gone",
    min: 0,
    max: 9,
    band: { min: 2, max: 4 },
  });
  assert.equal(semi.includes("NaN"), false);
  assert.equal(count(semi, 'class="gc-needle"'), 0);
});

test("a compare card places a marker per entity over the band", () => {
  const html = render({
    mode: "compare",
    name: "Salt",
    min: 2000,
    max: 4000,
    band: { min: 2500, max: 3500 },
    entities: [
      { entity: "sensor.lab", name: "Lab test" },
      { entity: "sensor.cell", name: "Cell average" },
    ],
  });
  assert.match(html, /class="gc-band" style="left:25\.00%;width:50\.00%"/);
  assert.match(html, /class="gc-marker" data-series="1" style="left:52\.35%"/);
  assert.match(html, /class="gc-marker" data-series="2" style="left:70\.95%"/);
  assert.match(html, /class="gc-delta">\+372 vs Lab test</);
  assert.match(html, />2,000</);
  assert.match(html, /Target 2,500 – 3,500/);
});

test("names, units and states are written as text", () => {
  const evil: Record<string, HaState> = {
    "sensor.x": st("5", { friendly_name: `<img src=x onerror="a()">`, unit_of_measurement: "<b>" }),
    "sensor.y": st("<script>"),
  };
  const html = renderCard(
    buildModel(
      parseConfig({
        entity: "sensor.x",
        scope: "a&b",
        rows: [{ entity: "sensor.y", name: "'q'" }],
      }),
      evil,
      "en-US",
    ),
    DEFAULT_LABELS,
  );
  assert.equal(/<img|<script|<b>/.test(html), false);
  assert.match(html, /&lt;img src=x onerror=&quot;a\(\)&quot;&gt;/);
  assert.match(html, /a&amp;b/);
});

test("a very narrow band with no scale set still draws, with no NaN", () => {
  for (const mode of ["semicircle", "ring"] as const) {
    const html = render({ mode, entity: "sensor.two", band: { min: 1e-7, max: 3e-7 } });
    assert.equal(html.includes("NaN"), false, mode);
    assert.match(html, /High/, mode);
  }
});

test("the header dot carries the card's worst tone", () => {
  assert.match(
    render({ entity: "sensor.fc", min: 0, max: 9, band: "attributes" }),
    /class="gc" data-mode="ring" data-tone="bad"/,
  );
});

test("a value on a band's lower edge lights the in-range segment", () => {
  const html = render({
    mode: "semicircle",
    entity: "sensor.two",
    min: 0,
    max: 9,
    band: { min: 2, max: 4 },
  });
  assert.equal(count(html, 'data-on="true"'), 1);
  assert.match(html, /class="gc-seg" data-tone="ok" data-on="true"/);
  assert.match(html, /Near limit/);
});

test("the scale's numbers keep enough digits for a small-valued sensor", () => {
  const small = { decimals: 3, min: 0, max: 0.01, band: { min: 0.001, max: 0.004 } };
  const html = render({ mode: "compare", ...small, entities: ["sensor.tiny1", "sensor.tiny2"] });
  assert.match(html, /Target 0\.001 – 0\.004/);
  assert.match(html, />0\.01</);
  const semi = render({ mode: "semicircle", ...small, entity: "sensor.tiny1" });
  for (const tick of ["0.001", "0.004", "0.01"]) assert.ok(semi.includes(`>${tick}<`), tick);
});

const SALT: RawConfig = {
  mode: "compare",
  name: "Salt",
  min: 2000,
  max: 4000,
  zones: [
    { to: 2500, tone: "bad", label: "Low" },
    { to: 3500, tone: "ok", label: "Good" },
    { tone: "warn", label: "High" },
  ],
  entities: [
    { entity: "sensor.lab", name: "Lab test" },
    { entity: "sensor.cell", name: "Cell average" },
  ],
};

test("a compare card draws its zones as bands along the bar", () => {
  const html = render(SALT);
  assert.equal(count(html, 'class="gc-bar-zone"'), 3);
  assert.match(
    html,
    /<div class="gc-bar-zones" aria-hidden="true"><div class="gc-bar-zone" data-tone="bad" data-first="true" style="left:0\.00%;width:25\.00%"><\/div>/,
  );
  assert.match(html, /class="gc-bar-zone" data-tone="ok" style="left:25\.00%;width:50\.00%"/);
  assert.match(html, /class="gc-bar-zone" data-tone="warn" style="left:75\.00%;width:25\.00%"/);
  // The markers are drawn after the bands, so they sit over them.
  assert.ok(html.indexOf("gc-bar-zones") < html.indexOf("gc-marker"));
  assert.equal(count(html, 'class="gc-marker"'), 2);
  assert.match(html, /class="gc-status" data-tone="ok"><span aria-hidden="true">●<\/span> Good</);
});

test("under the bar, each zone's edge is written where it falls", () => {
  const html = render(SALT);
  assert.match(html, /<span class="gc-edge" style="left:25\.00%">2,500<\/span>/);
  assert.match(html, /<span class="gc-edge" style="left:75\.00%">3,500<\/span>/);
  assert.match(html, /<div class="gc-ends"><span>2,000<\/span><span class="gc-edge"/);
  // An edge beside an end of the bar is left out, so the two numbers do not collide.
  const tight = render({
    ...SALT,
    zones: [{ to: 2050, tone: "bad" }, { to: 3950, tone: "ok" }, { tone: "warn" }],
  });
  assert.equal(count(tight, 'class="gc-edge"'), 0);
  assert.equal(count(tight, 'class="gc-bar-zone"'), 3);
  // So is an edge beside the one before it: the first of two close edges is written.
  const close = render({
    ...SALT,
    zones: [
      { to: 3000, tone: "bad" },
      { to: 3040, tone: "ok" },
      { to: 3600, tone: "warn" },
      { tone: "bad" },
    ],
  });
  assert.equal(count(close, 'class="gc-edge"'), 2);
  assert.match(close, /<span class="gc-edge" style="left:50\.00%">3,000<\/span>/);
  assert.doesNotMatch(close, />3,040</);
  assert.match(close, /<span class="gc-edge" style="left:80\.00%">3,600<\/span>/);
  assert.equal(count(close, 'class="gc-bar-zone"'), 4);
});

test("a compare card's bar says what its bands mean", () => {
  assert.match(
    render(SALT),
    /role="img" aria-label="Lab test 3,047, Cell average 3,419; 2,000 – 4,000; Low 2,000 – 2,500, Good 2,500 – 3,500, High 3,500 – 4,000"/,
  );
});

test("zones win over a band on a compare card, and no zones leave the band", () => {
  const both = render({ ...SALT, band: { min: 2500, max: 3500 } });
  assert.equal(count(both, 'class="gc-band"'), 0);
  assert.equal(count(both, 'class="gc-bar-zone"'), 3);
  assert.doesNotMatch(both, /Target/);
  const { zones: _zones, ...plain } = SALT;
  const none = render(plain);
  assert.equal(count(none, "gc-bar-zone"), 0);
  assert.equal(count(none, 'class="gc-edge"'), 0);
  assert.equal(count(none, 'class="gc-status"'), 0);
});

test("with show_zones off a compare card keeps the zones' words on a plain bar", () => {
  const html = render({ ...SALT, show_zones: false });
  assert.equal(count(html, "gc-bar-zone"), 0);
  assert.equal(count(html, 'class="gc-edge"'), 0);
  assert.match(html, /class="gc-status" data-tone="ok"><span aria-hidden="true">●<\/span> Good</);
  const withBand = render({ ...SALT, show_zones: false, band: { min: 2500, max: 3500 } });
  assert.match(withBand, /class="gc-band" style="left:25\.00%;width:50\.00%"/);
  assert.match(withBand, /Target 2,500 – 3,500/);
});

test("a zone's own color is drawn in place of its tone's, in every mode", () => {
  const zones = [
    { to: 2500, tone: "bad" as const, label: "Low", color: "#a78bfa" },
    { tone: "ok" as const, label: "Good" },
  ];
  const bar = render({ ...SALT, zones });
  assert.match(
    bar,
    /class="gc-bar-zone" data-tone="bad" data-first="true" style="left:0\.00%;width:25\.00%;--gc-tone:#a78bfa"/,
  );
  assert.match(
    bar,
    /class="gc-bar-zone" data-tone="ok" style="left:25\.00%;width:75\.00%"><\/div>/,
  );
  const dial = render({ mode: "semicircle", entity: "sensor.lab", min: 2000, max: 4000, zones });
  assert.match(dial, /class="gc-seg" data-tone="bad" style="--gc-tone:#a78bfa" d="/);
  assert.match(dial, /class="gc-seg" data-tone="ok" data-on="true" d="/);
  const ring = render({ mode: "ring", entity: "sensor.lab", min: 2000, max: 4000, zones });
  assert.match(ring, /class="gc-seg" data-tone="bad" style="--gc-tone:#a78bfa" d="/);
});

test("with taps on, each reading and row is a button that names its entity", () => {
  const tappable = (raw: RawConfig) => {
    const model = buildModel(parseConfig(raw), STATES, "en-US");
    return renderCard(model, DEFAULT_LABELS);
  };
  const ring = tappable({ entity: "sensor.fc", rows: [{ entity: "sensor.ph", name: "pH" }] });
  assert.match(
    ring,
    /<div class="gc-ring" data-entity="sensor\.fc" role="button" tabindex="0" aria-label="Free Chlorine 5\.95 ppm">/,
  );
  assert.match(
    ring,
    /<div class="gc-row" data-entity="sensor\.ph" role="button" tabindex="0" aria-label="pH 8">/,
  );
  const dial = tappable({ mode: "semicircle", entity: "sensor.lsi", min: -1, max: 1 });
  assert.match(dial, /<div class="gc-dial" data-entity="sensor\.lsi" role="button"/);
  const bar = tappable({ mode: "compare", entities: ["sensor.lab", "sensor.cell"] });
  assert.equal(count(bar, 'class="gc-panel" data-entity="sensor.'), 2);
  // The marks on the bar are not buttons: the panels above them are.
  assert.equal(count(bar, 'class="gc-marker" data-entity'), 0);
});

test("with taps off, nothing is a button", () => {
  const html = render({
    entity: "sensor.fc",
    rows: ["sensor.ph"],
    tap_action: { action: "none" },
  });
  assert.equal(html.includes("data-entity"), false);
  assert.equal(html.includes('role="button"'), false);
  assert.equal(html.includes("tabindex"), false);
});

test("a tap that navigates makes the whole card one button, and no part a button", () => {
  const html = render({
    entity: "sensor.fc",
    rows: ["sensor.ph"],
    tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" },
  });
  assert.match(
    html,
    /^<div class="gc" data-mode="ring" data-tone="[a-z]+" role="button" tabindex="0">/,
  );
  assert.equal(count(html, 'role="button"'), 1);
  assert.equal(count(html, "tabindex"), 1);
  // Nothing opens a part, so no part names its entity.
  assert.equal(html.includes("data-entity"), false);
  // The path is not written into the card: the element reads it from the config.
  assert.equal(html.includes("greenhouse"), false);
});

test("a hold or a double tap that opens a part names it without making it a button", () => {
  const html = render({
    entity: "sensor.fc",
    rows: ["sensor.ph"],
    tap_action: { action: "navigate", navigation_path: "/a" },
    hold_action: { action: "more-info" },
  });
  assert.match(html, /<div class="gc-ring" data-entity="sensor\.fc">/);
  assert.match(html, /<div class="gc-row" data-entity="sensor\.ph">/);
  assert.equal(count(html, 'role="button"'), 1, "only the card is a button");
  assert.match(html, /^<div class="gc"[^>]* role="button" tabindex="0" data-hold="true">/);

  const tapNone = render({
    entity: "sensor.fc",
    tap_action: { action: "none" },
    double_tap_action: { action: "more-info" },
  });
  assert.match(tapNone, /<div class="gc-ring" data-entity="sensor\.fc">/);
  assert.equal(tapNone.includes('role="button"'), false);
  assert.equal(tapNone.includes("data-hold"), false);
});

test("an entity id from the config is escaped where it becomes an attribute", () => {
  // parseConfig lets anything without a space follow the dot.
  const html = render({ entity: 'sensor.a"><b>' });
  assert.equal(html.includes('"><b>'), false);
  assert.match(html, /data-entity="sensor\.a&quot;&gt;&lt;b&gt;"/);
});

test("a sensor with no reading is marked, so the card can gray it", () => {
  const html = render({ entities: ["sensor.gone", "sensor.fc"], min: 0, max: 9 });
  assert.equal(count(html, 'data-off="true"'), 1);
  assert.match(
    html,
    /class="gc-status" data-tone="off"><span aria-hidden="true">○<\/span> Unavailable/,
  );
  // The header's dot is gray too, not the color of a healthy card.
  assert.match(html, /<div class="gc" data-mode="ring" data-tone="off">/);
});

test("a reading in an info zone shows the info tone and its symbol", () => {
  const html = render({
    mode: "semicircle",
    entity: "sensor.two",
    min: 0,
    max: 3,
    zones: [
      { to: 1, tone: "ok", label: "Fine" },
      { tone: "info", label: "Let dry" },
    ],
  });
  assert.match(
    html,
    /class="gc-status" data-tone="info"><span aria-hidden="true">◇<\/span> Let dry</,
  );
  assert.match(html, /class="gc-seg" data-tone="info" data-on="true"/);
});

const BATTERY: RowConfig = {
  entity: "sensor.batt",
  name: "Battery",
  decimals: 1,
  zones: [{ to: 1.1, tone: "warn", label: "Low" }, { tone: "neutral" }],
};

test("a row writes its zone's symbol and word before its value", () => {
  const html = render({ entity: "sensor.two", rows: [BATTERY] });
  assert.match(
    html,
    /class="gc-row-value" data-tone="warn"><span aria-hidden="true">◆<\/span> Low · 1\.1 V</,
  );
});

test("a row placed in the footer is drawn there and not as a line of its own", () => {
  const low = render({ entity: "sensor.two", rows: [{ ...BATTERY, place: "footer" }] });
  assert.ok(!low.includes('class="gc-rows"'));
  assert.match(
    low,
    /class="gc-foot-row" data-tone="warn"[^>]*><span aria-hidden="true">◆<\/span> Low · 1\.1 V</,
  );
  assert.match(low, /class="gc-foot-row"[^>]*data-entity="sensor\.batt"/);
  const fine = render({
    entity: "sensor.two",
    footer: "Checked daily",
    rows: [{ ...BATTERY, entity: "sensor.batt_ok", place: "footer" }, "sensor.cu"],
  });
  assert.match(fine, /class="gc-foot-row" data-tone="neutral"[^>]*>Battery 1\.6 V</);
  assert.match(fine, /class="gc-foot-text">Checked daily</);
  assert.equal(count(fine, 'class="gc-row"'), 1);
});

const PLANT_ZONES: RawConfig["zones"] = [
  { to: 30, tone: "bad", label: "Needs water" },
  { to: 60, tone: "ok", label: "Ideal" },
  { tone: "info", label: "Let dry" },
];
const PLANT: RawConfig = {
  mode: "bar",
  name: "Monstera",
  entity: "sensor.soil",
  min: 0,
  max: 100,
  zones: PLANT_ZONES,
};

test("a bar draws one sensor's zones, lights its zone and marks the value", () => {
  const html = render(PLANT);
  assert.match(html, /data-mode="bar"/);
  assert.equal(count(html, 'class="gc-bar-zone"'), 3);
  assert.match(html, /class="gc-bar-zone" data-tone="ok" data-on="true"/);
  assert.equal(count(html, 'data-on="true"'), 1);
  assert.match(html, /class="gc-marker gc-marker-solo" style="left:37\.00%/);
  assert.ok(!html.includes("gc-panel"));
  assert.match(html, /class="gc-head"/);
  assert.match(html, /class="gc-value">37</);
  assert.match(html, /data-tone="ok"><span aria-hidden="true">●<\/span> Ideal</);
  for (const edge of ["30", "60"]) assert.ok(html.includes(`>${edge}<`), edge);
  assert.match(html, /role="img" aria-label="[^"]*Needs water 0 – 30/);
  assert.match(html, /class="gc-solo" data-entity="sensor\.soil" role="button"/);
});

test("a value past the scale stops at the end and lights the last zone", () => {
  const html = render({ ...PLANT, entity: "sensor.over" });
  assert.match(html, /gc-marker-solo" style="left:100\.00%/);
  assert.match(html, /class="gc-bar-zone" data-tone="info" data-on="true"/);
});

test("a bar with no reading draws no marker and lights no zone", () => {
  const html = render({ ...PLANT, entity: "sensor.gone" });
  assert.ok(!html.includes("gc-marker"));
  assert.ok(!html.includes("data-on"));
  assert.match(html, /data-off="true"/);
});

test("a bar with a band and no zones writes the target between the ends", () => {
  const html = render({ mode: "bar", entity: "sensor.soil", band: { min: 30, max: 60 } });
  assert.match(html, /class="gc-band"/);
  assert.match(html, /Target 30 – 60/);
});

test("a bar's marker takes the entity's color", () => {
  const html = render({
    ...PLANT,
    entity: undefined,
    entities: [{ entity: "sensor.soil", color: "#2dd4bf" }],
  });
  assert.match(html, /gc-marker-solo" style="left:37\.00%;color:#2dd4bf"/);
});

test("a comparison lights no zone: it holds several values", () => {
  const html = render({
    mode: "compare",
    entities: ["sensor.soil", "sensor.over"],
    min: 0,
    max: 100,
    zones: PLANT_ZONES,
  });
  assert.ok(!html.includes("data-on"));
});

const WITH: RawConfig = { ...PLANT, picture: "/local/p.jpg" };

test("a bar with a picture is the picture, the pill, the name line and the bar", () => {
  const html = render(WITH);
  assert.match(html, /class="gc" data-mode="bar" data-tone="ok" data-picture="true"/);
  assert.match(
    html,
    /<img class="gc-img gc-img-a" data-fit="cover" data-front="true" src="\/local\/p\.jpg" alt="">/,
  );
  assert.equal(count(html, "<img"), 1);
  assert.match(html, /class="gc-pill" data-tone="ok"><span aria-hidden="true">●<\/span> Ideal</);
  assert.match(html, /class="gc-title-name">Monstera</);
  assert.match(html, /class="gc-title-value" aria-hidden="true"><span class="gc-value">37</);
  assert.ok(!html.includes("gc-head") && !html.includes("gc-hero-main"));
  assert.ok(!html.includes("gc-status"));
  assert.match(html, /class="gc-picture" style="aspect-ratio:1\.3333" data-entity="sensor\.soil">/);
  assert.match(html, /class="gc-marker gc-marker-solo"/);
});

test("a picture address is escaped", () => {
  assert.match(
    render({ ...PLANT, picture: '/local/a"b<c.jpg' }),
    /src="\/local\/a&quot;b&lt;c\.jpg"/,
  );
});

test("with a picture and no reading, the pill says so", () => {
  const html = render({ ...WITH, entity: "sensor.gone" });
  assert.match(
    html,
    /class="gc-pill" data-tone="off"><span aria-hidden="true">○<\/span> Unavailable</,
  );
  assert.match(html, /class="gc-title" data-off="true"/);
  assert.match(html, /class="gc-value">—</);
  assert.ok(!html.includes("gc-marker"));
});

test("status: false writes the status on the name line and draws no pill", () => {
  const html = render({ ...PLANT, picture: { image: "/local/p.jpg", status: false } });
  assert.ok(!html.includes("gc-pill"));
  assert.match(
    html,
    /class="gc-title-value" aria-hidden="true">.*class="gc-status" data-tone="ok"/,
  );
});

test("a dial with a picture drops the line under it and keeps its needle", () => {
  const html = render({ ...WITH, mode: "semicircle" });
  assert.ok(!html.includes("gc-hero"));
  assert.match(html, /class="gc-needle"/);
  assert.match(html, /class="gc-title-value" aria-hidden="true"><span class="gc-value">37</);
});

test("one ring with a picture keeps its number and drops its name and status", () => {
  const ring = render({ ...WITH, mode: "ring" });
  assert.ok(!ring.includes('class="gc-name"'));
  assert.ok(!ring.includes("gc-status"));
  assert.ok(!ring.includes("gc-title-value"));
  assert.match(ring, /class="gc-num"/);
  // With the pill off the status goes back under the ring.
  const quiet = render({ ...PLANT, mode: "ring", picture: { image: "/p.jpg", status: false } });
  assert.match(quiet, /class="gc-status" data-tone="ok"/);
  assert.ok(!quiet.includes('class="gc-name"'));
});

test("a group's picture is wide, is not a button, and its readings keep their words", () => {
  const html = render({
    mode: "ring",
    name: "Shelf",
    entities: ["sensor.soil", "sensor.gone", "sensor.two"],
    zones: PLANT_ZONES,
    min: 0,
    max: 100,
    picture: "/local/p.jpg",
  });
  assert.match(html, /class="gc-picture" style="aspect-ratio:2\.3333">/);
  assert.equal(count(html, 'class="gc-name"'), 3);
  assert.match(
    html,
    /class="gc-pill" data-tone="bad"><span aria-hidden="true">▼<\/span> 1 out of range</,
  );
  assert.match(html, /class="gc-title-name">Shelf</);
  assert.ok(!html.includes("gc-title-scope"));
});

test("a scope is written after the name", () => {
  assert.match(
    render({ ...WITH, scope: "Soil" }),
    /class="gc-title-name">Monstera<\/span><span class="gc-title-scope">Soil</,
  );
});

test("two held pictures are both drawn, and only the front one is marked", () => {
  const html = renderCard(
    buildModel(parseConfig(WITH), STATES, "en-US"),
    DEFAULT_LABELS,
    undefined,
    {
      a: "/old.webp",
      b: "/local/p.jpg",
      front: "a",
      ready: { a: true, b: false },
    },
  );
  assert.match(
    html,
    /class="gc-img gc-img-a" data-fit="cover" data-front="true" src="\/old\.webp"/,
  );
  assert.match(html, /class="gc-img gc-img-b" data-fit="cover" src="\/local\/p\.jpg"/);
  const flipped = renderCard(
    buildModel(parseConfig(WITH), STATES, "en-US"),
    DEFAULT_LABELS,
    undefined,
    {
      a: "/old.webp",
      b: "/local/p.jpg",
      front: "b",
      ready: { a: true, b: true },
    },
  );
  assert.match(flipped, /class="gc-img gc-img-a" data-fit="cover" src="\/old\.webp"/);
  assert.match(flipped, /class="gc-img gc-img-b" data-fit="cover" data-front="true" src=/);
});

test("a picture that cannot be shown leaves the 1.0.0 drawing", () => {
  const shown = (raw: RawConfig, failed?: Set<string>) =>
    renderCard(buildModel(parseConfig(raw), STATES, "en-US", failed), DEFAULT_LABELS);
  assert.equal(shown(WITH, new Set(["/local/p.jpg"])), shown(PLANT));
});
