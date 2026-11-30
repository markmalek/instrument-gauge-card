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
    "columns",
    "near",
    "footer",
    "color_scheme",
    "tap_action",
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
    rows: [{ entity: "sensor.c", name: "C", format: "date", map: { on: "On" } }],
    columns: 2,
    near: 0.2,
    footer: "Footer",
    color_scheme: "dark",
    tap_action: { action: "none" },
  };
  const { assertConfig } = configForm();
  assert.doesNotThrow(() => assertConfig(written));
  const config = parseConfig(written);
  assert.equal(config.entities.length, 2);
  assert.equal(config.tap, "none");
  assert.equal(config.showZones, false);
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
  assert.deepEqual(pick("mode").sort(), ["bar", "compare", "ring", "semicircle"]);
  assert.deepEqual(pick("color_scheme").sort(), ["auto", "dark", "light"]);
});

test("a config the form cannot show turns the form off", () => {
  const { assertConfig } = configForm();
  // Entity ids alone: the form's list edits entries with their own options.
  assert.throws(() => assertConfig({ entities: ["sensor.a"] }), /entities/);
  assert.throws(() => assertConfig({ entity: "sensor.a", rows: ["sensor.b"] }), /rows/);
  // `band: attributes` is a word where the form has two numbers.
  assert.throws(() => assertConfig({ entity: "sensor.a", band: "attributes" }), /target range/);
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
  // No help is undefined, so Home Assistant draws none.
  assert.equal(computeHelper({ name: "footer" }), undefined);
});
