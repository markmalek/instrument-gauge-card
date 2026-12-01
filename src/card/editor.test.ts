import assert from "node:assert/strict";
import { test } from "node:test";
import { parseConfig, type RawConfig } from "./config";
import { configForm, type FormSchema, SCHEMA } from "./editor";

/** Every named field of the form, however deep in a row or a section. */
function fields(schema: FormSchema[], path = ""): string[] {
  return schema.flatMap((item) => {
    const name = String(item.name ?? "");
    const here = name ? `${path}${name}` : path.replace(/\.$/, "");
    const inner = Array.isArray(item.schema)
      ? fields(item.schema as FormSchema[], name ? `${here}.` : path)
      : [];
    return item.selector ? [here, ...inner] : inner;
  });
}

test("the form's fields are options the card reads", () => {
  const names = fields(SCHEMA);
  assert.deepEqual(names, [
    "mode",
    "entity",
    "entities",
    "name",
    "scope",
    "min",
    "max",
    "unit",
    "decimals",
    "band.min",
    "band.max",
    "zones",
    "show_zones",
    "rows",
    "picture.image",
    "picture.entity",
    "picture.aspect_ratio",
    "picture.fit",
    "picture.status",
    "picture.rules",
    "columns",
    "near",
    "footer",
    "color_scheme",
    "tap_action",
    "hold_action",
    "double_tap_action",
  ]);
});

test("what the form writes is a config the card accepts", () => {
  // One value per field, as Home Assistant's controls would write them.
  const written: RawConfig = {
    mode: "compare",
    entities: [
      { entity: "sensor.a", name: "A", color: "teal" },
      { entity: "sensor.b", decimals: 1 },
    ],
    name: "Name",
    scope: "Scope",
    min: 0,
    max: 60,
    unit: "%",
    decimals: 0,
    band: { min: 10, max: 30 },
    zones: [{ to: 30, tone: "ok", label: "Dry" }, { tone: "bad" }],
    show_zones: false,
    rows: [
      { entity: "sensor.c", name: "C", format: "date", map: { on: "On" } },
      { entity: "sensor.d", place: "footer", zones: [{ to: 1, tone: "warn", label: "Low" }] },
    ],
    picture: {
      image: "/local/p.jpg",
      entity: "image.p",
      aspect_ratio: "3:4",
      fit: "contain",
      status: false,
      rules: [{ image: "/local/q.jpg", tone: "bad" }],
    },
    columns: 2,
    near: 0.2,
    footer: "Footer",
    color_scheme: "dark",
    tap_action: { action: "navigate", navigation_path: "/lovelace/plants" },
    hold_action: { action: "more-info" },
    double_tap_action: { action: "none" },
  };
  const { assertConfig } = configForm();
  assert.doesNotThrow(() => assertConfig(written));
  const config = parseConfig(written);
  assert.equal(config.entities.length, 2);
  assert.deepEqual(config.actions, {
    tap: { action: "navigate", path: "/lovelace/plants", replace: false },
    hold: { action: "more-info" },
    double_tap: { action: "none" },
  });
  assert.equal(config.showZones, false);
  assert.equal(config.picture?.rules.length, 1);
  assert.equal(config.rows[1].place, "footer");
});

test("every option the form offers is one the card knows", () => {
  const pick = (name: string) => {
    const found = JSON.stringify(SCHEMA).match(
      new RegExp(
        `"name":"${name}","selector":\\{"select":\\{"mode":"dropdown","options":(\\[[^\\]]*\\])`,
      ),
    );
    return (JSON.parse(found?.[1] ?? "[]") as { value: string }[]).map((option) => option.value);
  };
  for (const mode of pick("mode"))
    assert.doesNotThrow(() => parseConfig({ entity: "s.a", mode } as RawConfig));
  for (const color_scheme of pick("color_scheme")) {
    assert.doesNotThrow(() => parseConfig({ entity: "s.a", color_scheme } as RawConfig));
  }
  for (const fit of pick("fit")) {
    assert.doesNotThrow(() =>
      parseConfig({ entity: "s.a", picture: { image: "/p.jpg", fit } } as RawConfig),
    );
  }
  assert.deepEqual(pick("fit").sort(), ["contain", "cover"]);
  // The tones a zone may take, and where a row may be placed.
  const offered = JSON.stringify(SCHEMA);
  for (const tone of ["ok", "warn", "bad", "info", "neutral"]) {
    assert.ok(offered.includes(`"value":"${tone}"`), tone);
  }
  assert.ok(offered.includes('"value":"footer"'));
  assert.deepEqual(pick("mode").sort(), ["bar", "compare", "ring", "semicircle"]);
  assert.deepEqual(pick("color_scheme").sort(), ["auto", "dark", "light"]);
  // Every action the form offers, for each way of pressing, is one the card performs.
  for (const key of ["tap_action", "hold_action", "double_tap_action"]) {
    const found = offered.match(
      new RegExp(`"name":"${key}","selector":\\{"ui_action":\\{"actions":(\\[[^\\]]*\\])`),
    );
    const actions = JSON.parse(found?.[1] ?? "[]") as string[];
    assert.deepEqual(actions.sort(), ["more-info", "navigate", "none"], key);
    for (const action of actions) {
      const raw = { action, navigation_path: "/lovelace/0" };
      assert.doesNotThrow(() => parseConfig({ entity: "s.a", [key]: raw } as RawConfig));
    }
  }
});

test("a config the form cannot show turns the form off", () => {
  const { assertConfig } = configForm();
  // Entity ids alone: the form's list edits entries with their own options.
  assert.throws(() => assertConfig({ entities: ["sensor.a"] }), /entities/);
  assert.throws(() => assertConfig({ entity: "sensor.a", rows: ["sensor.b"] }), /rows/);
  // `band: attributes` is a word where the form has two numbers.
  assert.throws(() => assertConfig({ entity: "sensor.a", band: "attributes" }), /target range/);
  // A picture written as an address alone is text where the form has a group of fields.
  assert.throws(() => assertConfig({ entity: "sensor.a", picture: "/local/p.jpg" }), /picture/);
  assert.doesNotThrow(() => assertConfig({ entity: "sensor.a", picture: { image: "/p.jpg" } }));
  // What the form does not show at all is left alone.
  assert.doesNotThrow(() => assertConfig({ entity: "sensor.a", labels: { high: "Hoch" } }));
  assert.doesNotThrow(() => assertConfig({ entity: "sensor.a" }));
});

test("fields carry labels and a few carry help", () => {
  const { computeLabel, computeHelper } = configForm();
  for (const name of new Set(fields(SCHEMA).map((path) => path.split(".").pop() ?? ""))) {
    assert.ok(computeLabel({ name }), `${name} has a label`);
  }
  assert.match(computeHelper({ name: "near" }) ?? "", /near the limit/);
  // The picture's entity is not the gauge's: it has its own label and help.
  const pictureEntity = { name: "entity", key: "picture.entity" };
  assert.match(computeLabel(pictureEntity) ?? "", /picture/i);
  assert.match(computeHelper(pictureEntity) ?? "", /picture/i);
  assert.match(computeHelper({ name: "entity" }) ?? "", /One sensor/);
  // No help is undefined, so Home Assistant draws none.
  assert.equal(computeHelper({ name: "footer" }), undefined);
});
