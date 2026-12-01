import assert from "node:assert/strict";
import { test } from "node:test";
import { isWide, parseConfig } from "./config";
import { PLACEHOLDER_PAGES } from "./format";

test("one entity is a ring with the default words", () => {
  const c = parseConfig({ type: "custom:instrument-gauge-card", entity: "sensor.room_humidity" });
  assert.equal(c.mode, "ring");
  assert.deepEqual(c.entities, [{ entity: "sensor.room_humidity" }]);
  assert.equal(c.near, 0.1);
  assert.equal(c.colorScheme, "auto");
  assert.deepEqual(c.actions, {
    tap: { action: "more-info" },
    hold: { action: "none" },
    double_tap: { action: "none" },
  });
  assert.deepEqual(c.rows, []);
  assert.equal(c.labels.near_limit, "Near limit");
});

test("card-level scale, band and unit reach every entity that sets none", () => {
  const c = parseConfig({
    mode: "ring",
    min: 0,
    max: 9,
    band: "attributes",
    unit: "ppm",
    entities: ["sensor.a", { entity: "sensor.b", max: 1, band: { min: 0, max: 0.4 } }],
  });
  assert.deepEqual(c.entities[0], {
    entity: "sensor.a",
    min: 0,
    max: 9,
    band: "attributes",
    unit: "ppm",
  });
  assert.deepEqual(c.entities[1], {
    entity: "sensor.b",
    min: 0,
    max: 1,
    band: { min: 0, max: 0.4 },
    unit: "ppm",
  });
});

test("a compare card keeps one scale and one band for all its markers", () => {
  const c = parseConfig({
    mode: "compare",
    min: 2000,
    max: 4000,
    band: { min: 2500, max: 3500 },
    entities: [{ entity: "sensor.lab", name: "Lab test", min: 0 }, "sensor.cell"],
  });
  assert.equal(c.entities[0].min, 2000);
  assert.deepEqual(c.entities[1].band, { min: 2500, max: 3500 });
});

test("rows take an id or an object, and words can be replaced", () => {
  const c = parseConfig({
    entity: "sensor.a",
    rows: [
      "sensor.b",
      { entity: "binary_sensor.c", name: "Cell", map: { on: "Generating" }, tones: { on: "ok" } },
    ],
    labels: { in_range: "Im Bereich" },
  });
  assert.deepEqual(c.rows[0], { entity: "sensor.b" });
  assert.equal(c.rows[1].map?.on, "Generating");
  assert.equal(c.labels.in_range, "Im Bereich");
  assert.equal(c.labels.high, "High");
});

test("a config that cannot draw says which option is wrong", () => {
  assert.throws(() => parseConfig(undefined), /needs a config/);
  assert.throws(() => parseConfig({}), /needs an entity/);
  assert.throws(() => parseConfig({ entity: "nope" }), /not an entity id/);
  assert.throws(
    () => parseConfig({ entity: "sensor.a", mode: "dial" as never }),
    /mode must be one of/,
  );
  assert.throws(() => parseConfig({ entity: "sensor.a", min: 5, max: 5 }), /min must be below max/);
  assert.throws(
    () => parseConfig({ entity: "sensor.a", band: { min: 4, max: 2 } }),
    /band min must not be above/,
  );
  assert.throws(
    () =>
      parseConfig({
        entity: "sensor.a",
        zones: [
          { to: 5, tone: "ok" },
          { to: 3, tone: "bad" },
        ],
      }),
    /zones must rise/,
  );
  assert.throws(
    () => parseConfig({ entity: "sensor.a", zones: [{ to: 5, tone: "red" as never }] }),
    /tone must be one of/,
  );
  assert.throws(
    () => parseConfig({ mode: "semicircle", entities: ["sensor.a", "sensor.b"] }),
    /semicircle shows one entity/,
  );
  assert.throws(
    () => parseConfig({ mode: "compare", entities: ["s.a", "s.b", "s.c", "s.d", "s.e"] }),
    /at most 4/,
  );
  assert.throws(
    () => parseConfig({ entities: Array.from({ length: 13 }, (_, i) => `sensor.x${i}`) }),
    /at most 12/,
  );
  assert.throws(() => parseConfig({ entity: "sensor.a", near: 0.6 }), /near must be from 0 to 0.5/);
});

test("a row's format is date or datetime, and anything else is refused", () => {
  const c = parseConfig({
    entity: "sensor.a",
    rows: [
      { entity: "input_datetime.a", format: "date" },
      { entity: "input_datetime.a", format: "datetime" },
      { entity: "input_datetime.a" },
    ],
  });
  assert.equal(c.rows[0].format, "date");
  assert.equal(c.rows[1].format, "datetime");
  assert.equal("format" in c.rows[2], false);
  assert.throws(
    () =>
      parseConfig({
        entity: "sensor.a",
        rows: [{ entity: "input_datetime.a", format: "relative" as "date" }],
      }),
    /a row's format must be one of date, datetime/,
  );
});

const zoned = (zone: Record<string, unknown>, more: Record<string, unknown> = {}) =>
  parseConfig({ entity: "sensor.a", zones: [zone as never], ...more });

test("a zone can carry its own color, and only a plain CSS color", () => {
  const named = zoned({ to: 30, tone: "ok", label: "Dry", color: "#2dd4bf" });
  assert.deepEqual(named.entities[0].zones, [
    { to: 30, tone: "ok", label: "Dry", color: "#2dd4bf" },
  ]);
  assert.equal(
    zoned({ tone: "ok", color: "rgb(45, 212, 191)" }).entities[0].zones?.[0].color,
    "rgb(45, 212, 191)",
  );
  assert.equal(zoned({ tone: "ok", color: "teal" }).entities[0].zones?.[0].color, "teal");
  assert.equal("color" in (zoned({ tone: "ok" }).entities[0].zones?.[0] ?? {}), false);
  assert.equal(
    zoned({ tone: "ok", color: "var(--accent-color)" }).entities[0].zones?.[0].color,
    "var(--accent-color)",
  );
  for (const color of ["red; background: blue", 'red" onload="x', "url(x)", "red}"]) {
    assert.throws(() => zoned({ tone: "ok", color }), /a zone's color must be a plain CSS color/);
  }
});

test("zones are drawn unless show_zones turns them off", () => {
  assert.equal(parseConfig({ entity: "sensor.a" }).showZones, true);
  assert.equal(zoned({ tone: "ok" }, { show_zones: false }).showZones, false);
  assert.equal(zoned({ tone: "ok" }, { show_zones: true }).showZones, true);
  assert.throws(
    () => zoned({ tone: "ok" }, { show_zones: "no" as never }),
    /show_zones must be true or false/,
  );
});

test("color_scheme is auto, dark or light", () => {
  assert.equal(parseConfig({ entity: "sensor.a", color_scheme: "dark" }).colorScheme, "dark");
  assert.throws(
    () => parseConfig({ entity: "sensor.a", color_scheme: "sepia" as never }),
    /color_scheme must be one of auto, dark, light/,
  );
});

test("tap_action is more-info unless the config says otherwise", () => {
  const tap = (tap_action: unknown) =>
    parseConfig({ entity: "sensor.a", tap_action: tap_action as never }).actions.tap;
  assert.deepEqual(tap(undefined), { action: "more-info" });
  assert.deepEqual(tap({ action: "more-info" }), { action: "more-info" });
  assert.deepEqual(tap({ action: "none" }), { action: "none" });
  // An action the card does not perform is refused, not ignored.
  for (const bad of [{ action: "toggle" }, { action: "url" }, "none", {}]) {
    assert.throws(() => tap(bad), /tap_action must be \{ action: more-info \| navigate \| none \}/);
  }
});

test("navigate goes to its navigation_path, which it must have", () => {
  const actions = (raw: Record<string, unknown>) =>
    parseConfig({ entity: "sensor.a", ...raw } as never).actions;
  assert.deepEqual(
    actions({ tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" } }).tap,
    { action: "navigate", path: "/greenhouse/fern", replace: false },
  );
  // navigation_replace is passed on; a key the card does not use is left alone.
  assert.deepEqual(
    actions({
      hold_action: {
        action: "navigate",
        navigation_path: " /lovelace/0 ",
        navigation_replace: true,
        confirmation: true,
      },
    }).hold,
    { action: "navigate", path: "/lovelace/0", replace: true },
  );
  for (const key of ["tap_action", "hold_action", "double_tap_action"]) {
    for (const path of [undefined, "", "  ", 42]) {
      assert.throws(
        () => actions({ [key]: { action: "navigate", navigation_path: path } }),
        new RegExp(`${key} with action navigate needs a navigation_path, such as /lovelace/plants`),
      );
    }
  }
  assert.throws(
    () =>
      actions({
        tap_action: { action: "navigate", navigation_path: "/a", navigation_replace: "yes" },
      }),
    /tap_action's navigation_replace must be true or false/,
  );
});

test("hold_action and double_tap_action do nothing unless the config says so", () => {
  const config = parseConfig({
    entity: "sensor.a",
    hold_action: { action: "more-info" },
    double_tap_action: { action: "navigate", navigation_path: "/b" },
  });
  assert.deepEqual(config.actions.hold, { action: "more-info" });
  assert.deepEqual(config.actions.double_tap, { action: "navigate", path: "/b", replace: false });
  assert.throws(
    () => parseConfig({ entity: "sensor.a", hold_action: { action: "toggle" } } as never),
    /hold_action must be \{ action: more-info \| navigate \| none \}/,
  );
  assert.throws(
    () => parseConfig({ entity: "sensor.a", double_tap_action: "none" } as never),
    /double_tap_action must be/,
  );
});

test("info is a tone a zone and a row may take", () => {
  const config = parseConfig({
    entity: "s.a",
    zones: [{ tone: "info" }],
    rows: [{ entity: "s.b", tones: { on: "info" } }],
  });
  assert.equal(config.entities[0].zones?.[0].tone, "info");
  assert.equal(config.rows[0].tones?.on, "info");
});

test("a row's zones take no color, and its place is the footer or nothing", () => {
  const row = { entity: "s.b" };
  assert.throws(
    () => parseConfig({ entity: "s.a", rows: [{ ...row, zones: [{ tone: "ok", color: "red" }] }] }),
    /a row's zone takes no color/,
  );
  assert.throws(
    () =>
      parseConfig({
        entity: "s.a",
        rows: [
          { ...row, place: "footer" },
          { entity: "s.c", place: "footer" },
        ],
      }),
    /only one row may be placed in the footer/,
  );
  assert.throws(
    () => parseConfig({ entity: "s.a", rows: [{ ...row, place: "top" } as never] }),
    /a row's place must be footer/,
  );
  const ok = parseConfig({
    entity: "s.a",
    rows: [
      { ...row, place: "footer", zones: [{ to: 1, tone: "warn", label: "Low" }, { tone: "ok" }] },
    ],
  });
  assert.equal(ok.rows[0].place, "footer");
  assert.deepEqual(ok.rows[0].zones, [{ tone: "warn", label: "Low", to: 1 }, { tone: "ok" }]);
});

test("a bar shows one entity, at half a section", () => {
  assert.equal(parseConfig({ mode: "bar", entity: "s.a" }).mode, "bar");
  assert.throws(
    () => parseConfig({ mode: "bar", entities: ["s.a", "s.b"] }),
    /bar card shows at most 1/,
  );
  assert.equal(isWide(parseConfig({ mode: "bar", entity: "s.a" })), false);
  assert.equal(isWide(parseConfig({ mode: "compare", entity: "s.a" })), true);
  assert.equal(isWide(parseConfig({ entities: ["s.a", "s.b"] })), false);
  assert.equal(isWide(parseConfig({ entities: ["s.a", "s.b", "s.c"] })), true);
});

test("a picture is an address, or an address with a shape, a fit and a status", () => {
  assert.deepEqual(parseConfig({ entity: "s.a", picture: "/local/p.jpg" }).picture, {
    image: "/local/p.jpg",
    fit: "cover",
    status: true,
    rules: [],
  });
  const full = parseConfig({
    entity: "s.a",
    picture: { entity: "image.plant", aspect_ratio: "21/9", fit: "contain", status: false },
  }).picture;
  assert.deepEqual(full, {
    entity: "image.plant",
    aspectRatio: 21 / 9,
    fit: "contain",
    status: false,
    rules: [],
  });
  const ratio = (aspect_ratio: unknown) =>
    parseConfig({ entity: "s.a", picture: { image: "/p.jpg", aspect_ratio } as never }).picture
      ?.aspectRatio;
  assert.equal(ratio("4:3"), 4 / 3);
  assert.equal(ratio("3x4"), 3 / 4);
  assert.equal(ratio(1.5), 1.5);
  assert.equal(ratio("1.5"), 1.5);
  assert.equal(parseConfig({ entity: "s.a" }).picture, undefined);
});

test("a picture that cannot be right is refused with the reason", () => {
  const picture = (value: unknown) => () => parseConfig({ entity: "s.a", picture: value as never });
  for (const bad of ["javascript:alert(1)", "http://x.test/p.png", "data:image/png;base64,AAAA"]) {
    assert.throws(picture(bad), /picture.image must be a path or an https address/);
  }
  assert.throws(picture(7), /picture must be an address or a list of options/);
  assert.throws(picture({ image: "/p.jpg", aspect_ratio: "wide" }), /picture.aspect_ratio/);
  assert.throws(picture({ image: "/p.jpg", aspect_ratio: "4:0" }), /picture.aspect_ratio/);
  assert.throws(picture({ image: "/p.jpg", aspect_ratio: -1 }), /picture.aspect_ratio/);
  // A shape no picture has: the frame would be a hair, or taller than any screen.
  assert.throws(picture({ image: "/p.jpg", aspect_ratio: 0.00001 }), /picture.aspect_ratio/);
  assert.throws(picture({ image: "/p.jpg", aspect_ratio: "100:1" }), /picture.aspect_ratio/);
  assert.doesNotThrow(picture({ image: "/p.jpg", aspect_ratio: "1:5" }));
  assert.doesNotThrow(picture({ image: "/p.jpg", aspect_ratio: "5:1" }));
  assert.throws(
    picture({ image: "/p.jpg", fit: "stretch" }),
    /picture.fit must be cover or contain/,
  );
  assert.throws(picture({ image: "/p.jpg", status: "no" }), /picture.status must be true or false/);
  assert.throws(picture({ entity: "plant" }), /is not an entity id/);
});

test("picture rules: an image with a tone, an entity's state, or both", () => {
  const rules = parseConfig({
    entity: "s.a",
    picture: {
      rules: [
        { image: "/a.webp", tone: "bad", entity: "sun.sun", state: "below_horizon" },
        { image: "/b.webp", tone: ["bad", "off"] },
        { image: "/c.webp", entity: "switch.lamp", state: [true, "dim", 2] },
      ],
    },
  }).picture?.rules;
  assert.deepEqual(rules, [
    { image: "/a.webp", tones: ["bad"], entity: "sun.sun", states: ["below_horizon"] },
    { image: "/b.webp", tones: ["bad", "off"] },
    { image: "/c.webp", entity: "switch.lamp", states: ["on", "dim", "2"] },
  ]);
  const rule = (value: unknown) => () =>
    parseConfig({ entity: "s.a", picture: { rules: [value] } as never });
  const needs = /a picture rule needs a tone or an entity with a state/;
  assert.throws(rule({ image: "/x.webp" }), needs);
  assert.throws(rule({ image: "/x.webp", entity: "sun.sun" }), needs);
  assert.throws(rule({ image: "/x.webp", state: "on" }), needs);
  assert.throws(
    rule({ image: "http://x/y.png", tone: "bad" }),
    /must be a path or an https address/,
  );
  assert.throws(rule({ tone: "bad" }), /must be a path or an https address/);
  assert.throws(rule({ image: "/x.webp", tone: "red" }), /tone must be one of/);
  assert.throws(rule("/x.webp"), /each picture rule must be/);
  assert.throws(
    () => parseConfig({ entity: "s.a", picture: { rules: "x" } as never }),
    /picture.rules must be a list/,
  );
  const many = Array.from({ length: 51 }, () => ({ image: "/x.webp", tone: "bad" }));
  assert.throws(
    () => parseConfig({ entity: "s.a", picture: { rules: many } as never }),
    /at most 50 rules/,
  );
});

test("a picture with nothing to show is no picture, as the form may leave it", () => {
  // The form's Picture group can hold only a fit or a status, or an emptied address.
  for (const empty of [
    {},
    { fit: "cover" },
    { status: false },
    { image: "" },
    { image: "", rules: [] },
  ]) {
    assert.equal(parseConfig({ entity: "s.a", picture: empty } as never).picture, undefined);
  }
  assert.equal(parseConfig({ entity: "s.a", picture: "" } as never).picture, undefined);
});

test("a rule's tone written as a bare off is the tone off", () => {
  // YAML reads a bare `off` as false.
  const tones = (tone: unknown) =>
    parseConfig({ entity: "s.a", picture: { rules: [{ image: "/x.webp", tone }] } } as never)
      .picture?.rules[0].tones;
  assert.deepEqual(tones(false), ["off"]);
  assert.deepEqual(tones([false, "bad"]), ["off", "bad"]);
  assert.throws(() => tones(true), /tone must be one of/);
});

test("a picture address that a browser reads as another site is refused, in a rule too", () => {
  // A backslash is a slash to a browser: `/\\host` is `//host`, another site with no
  // scheme, which on an http dashboard is fetched over http.
  const sneaky = "/\\x.test/p.png";
  assert.throws(
    () => parseConfig({ entity: "s.a", picture: sneaky }),
    /picture.image must be a path or an https address/,
  );
  assert.throws(
    () => parseConfig({ entity: "s.a", picture: { image: sneaky } }),
    /picture.image must be a path or an https address/,
  );
  assert.throws(
    () =>
      parseConfig({
        entity: "s.a",
        picture: { image: "/local/p.jpg", rules: [{ image: sneaky, tone: "bad" }] },
      }),
    /a picture rule's image must be a path or an https address/,
  );
  // A path on the dashboard's own site and an explicit https address still pass.
  const ok = parseConfig({
    entity: "s.a",
    picture: {
      image: "/local/p.jpg",
      rules: [{ image: "https://example.com/dry.jpg", tone: "bad" }],
    },
  }).picture;
  assert.equal(ok?.image, "/local/p.jpg");
  assert.equal(ok?.rules[0].image, "https://example.com/dry.jpg");
});

test("a picture address that names a site is refused whichever site it names", () => {
  // The check reads an address against pages of its own. Naming one of those pages
  // must not make an address look like a path on the dashboard.
  const hosts = [...PLACEHOLDER_PAGES.map((page) => new URL(page).host), "page.invalid", "x.test"];
  for (const host of hosts) {
    for (const address of [`//${host}/p.png`, `/\\${host}/p.png`]) {
      assert.throws(
        () => parseConfig({ entity: "s.a", picture: address }),
        /picture.image must be a path or an https address/,
        address,
      );
      assert.throws(
        () => parseConfig({ entity: "s.a", picture: { image: address } }),
        /picture.image must be a path or an https address/,
        address,
      );
      assert.throws(
        () =>
          parseConfig({
            entity: "s.a",
            picture: { image: "/local/p.jpg", rules: [{ image: address, tone: "bad" }] },
          }),
        /a picture rule's image must be a path or an https address/,
        address,
      );
    }
  }
  // Ordinary paths pass, and a browser loads them from the dashboard they are on.
  const picture = parseConfig({
    entity: "s.a",
    picture: { image: "/local/p.jpg", rules: [{ image: "plants/dry.jpg", tone: "bad" }] },
  }).picture;
  for (const dashboard of [
    "http://ha.test:8123/lovelace/0",
    "https://home.example/plants/indoor",
  ]) {
    for (const address of [picture?.image ?? "", picture?.rules[0].image ?? ""]) {
      assert.equal(new URL(address, dashboard).origin, new URL(dashboard).origin, address);
    }
  }
});

test("https without its two slashes is refused: it means two things", () => {
  // `https:host/p.jpg` is another site on an http dashboard and a path on an https one.
  for (const address of ["https:example.com/p.jpg", "https:/example.com/p.jpg", "https:p.png"]) {
    assert.throws(
      () => parseConfig({ entity: "s.a", picture: address }),
      /picture.image must be a path or an https address/,
      address,
    );
    assert.throws(
      () => parseConfig({ entity: "s.a", picture: { image: address } }),
      /picture.image must be a path or an https address/,
      address,
    );
    assert.throws(
      () =>
        parseConfig({
          entity: "s.a",
          picture: { image: "/local/p.jpg", rules: [{ image: address, tone: "bad" }] },
        }),
      /a picture rule's image must be a path or an https address/,
      address,
    );
  }
  // A path and an address written with https:// pass, in any letter case.
  const picture = parseConfig({
    entity: "s.a",
    picture: {
      image: "HTTPS://example.com/p.jpg",
      rules: [
        { image: "https://example.com/dry.jpg", tone: "bad" },
        { image: "/local/night.jpg", entity: "sun.sun", state: "below_horizon" },
      ],
    },
  }).picture;
  assert.equal(picture?.image, "HTTPS://example.com/p.jpg");
  assert.deepEqual(
    picture?.rules.map((rule) => rule.image),
    ["https://example.com/dry.jpg", "/local/night.jpg"],
  );
  assert.equal(
    parseConfig({ entity: "s.a", picture: "/local/p.jpg" }).picture?.image,
    "/local/p.jpg",
  );
});
