// The card's visual editor: a form Home Assistant draws from this description, with
// the same controls its own cards use. The card ships no editor element of its own.
//
// The form shows the options most cards need. Home Assistant keeps every other key of
// the config as it is, so an option the form does not show (`labels`, a zone list on
// one entity) survives an edit made in the form. A config the form cannot show at all
// turns the form off, and Home Assistant opens its YAML editor instead (assertConfig).

import type { RawConfig } from "./config";

/** A field or a group of fields, as Home Assistant's form reads it. */
export type FormSchema = Record<string, unknown>;

/**
 * A field as Home Assistant hands it back when it asks for a label. `key` is this
 * form's own: it tells apart two fields that share a name, such as the gauge's entity
 * and the picture's.
 */
export interface FieldName {
  name: string;
  key?: string;
}

export interface ConfigForm {
  schema: FormSchema[];
  /** The label for a field; undefined leaves Home Assistant's own. */
  computeLabel: (schema: FieldName) => string | undefined;
  /** A longer text under a field. */
  computeHelper: (schema: FieldName) => string | undefined;
  /** Throws for a config the form cannot show. */
  assertConfig: (config: RawConfig) => void;
}

const TEXT = { text: {} };
const NUMBER = { number: { mode: "box", step: "any" } };
const DECIMALS = { number: { mode: "box", min: 0, max: 6, step: 1 } };
const ENTITY = { entity: {} };
const YAML = { object: {} };

const options = (pairs: Record<string, string>) => ({
  select: {
    mode: "dropdown",
    options: Object.entries(pairs).map(([value, label]) => ({ value, label })),
  },
});

const TONE = options({
  ok: "Good",
  warn: "Warning",
  bad: "Bad",
  info: "Worth knowing",
  neutral: "Neutral",
});

/** Home Assistant's action picker, offering the actions the card performs. */
const action = (absent: "more-info" | "none") => ({
  ui_action: { actions: ["more-info", "navigate", "none"], default_action: absent },
});

/** Fields side by side, written straight into the config (no key of their own). */
const row = (...schema: FormSchema[]): FormSchema => ({
  type: "grid",
  name: "",
  flatten: true,
  schema,
});

/** A section that opens, written straight into the config. */
const section = (title: string, ...schema: FormSchema[]): FormSchema => ({
  type: "expandable",
  name: "",
  flatten: true,
  title,
  schema,
});

const ZONES = {
  object: {
    multiple: true,
    label_field: "label",
    description_field: "to",
    fields: {
      to: { label: "Ends at", selector: NUMBER },
      tone: { label: "Tone", required: true, selector: TONE },
      label: { label: "Word", selector: TEXT },
      color: { label: "Color on the scale", selector: TEXT },
    },
  },
};

export const SCHEMA: FormSchema[] = [
  {
    name: "mode",
    selector: options({
      ring: "Ring",
      semicircle: "Dial",
      bar: "Bar",
      compare: "Comparison bar",
    }),
  },
  { name: "entity", selector: ENTITY },
  {
    name: "entities",
    selector: {
      object: {
        multiple: true,
        label_field: "entity",
        description_field: "name",
        fields: {
          entity: { label: "Entity", required: true, selector: ENTITY },
          name: { label: "Name", selector: TEXT },
          min: { label: "Scale starts at", selector: NUMBER },
          max: { label: "Scale ends at", selector: NUMBER },
          unit: { label: "Unit", selector: TEXT },
          decimals: { label: "Decimals", selector: DECIMALS },
          color: { label: "Marker color (comparison bar)", selector: TEXT },
          band: { label: "Target range (YAML)", selector: YAML },
          zones: { label: "Zones", selector: ZONES },
        },
      },
    },
  },
  row({ name: "name", selector: TEXT }, { name: "scope", selector: TEXT }),
  row({ name: "min", selector: NUMBER }, { name: "max", selector: NUMBER }),
  row({ name: "unit", selector: TEXT }, { name: "decimals", selector: DECIMALS }),
  {
    type: "expandable",
    name: "band",
    title: "Target range",
    schema: [row({ name: "min", selector: NUMBER }, { name: "max", selector: NUMBER })],
  },
  section(
    "Zones",
    { name: "zones", selector: ZONES },
    { name: "show_zones", default: true, selector: { boolean: {} } },
  ),
  section("Rows under the gauge", {
    name: "rows",
    selector: {
      object: {
        multiple: true,
        label_field: "entity",
        description_field: "name",
        fields: {
          entity: { label: "Entity", required: true, selector: ENTITY },
          name: { label: "Name", selector: TEXT },
          attribute: { label: "Attribute to show", selector: TEXT },
          unit: { label: "Unit", selector: TEXT },
          decimals: { label: "Decimals", selector: DECIMALS },
          format: {
            label: "Show a date as",
            selector: options({ date: "Date", datetime: "Date and time" }),
          },
          map: { label: "State to text (YAML)", selector: YAML },
          tones: { label: "State to tone (YAML)", selector: YAML },
          zones: { label: "Value to tone and word: zones (YAML)", selector: YAML },
          place: {
            label: "Where it is drawn",
            selector: options({ footer: "In the footer line" }),
          },
        },
      },
    },
  }),
  {
    type: "expandable",
    name: "picture",
    title: "Picture",
    schema: [
      { name: "image", selector: TEXT },
      { name: "entity", key: "picture.entity", selector: ENTITY },
      row(
        { name: "aspect_ratio", selector: TEXT },
        { name: "fit", selector: options({ cover: "Fill and crop", contain: "Show all of it" }) },
      ),
      { name: "status", default: true, selector: { boolean: {} } },
      { name: "rules", selector: YAML },
    ],
  },
  section(
    "Layout and behavior",
    row(
      { name: "columns", selector: { number: { mode: "box", min: 1, max: 12, step: 1 } } },
      { name: "near", selector: { number: { mode: "box", min: 0, max: 0.5, step: 0.01 } } },
    ),
    { name: "footer", selector: TEXT },
    {
      name: "color_scheme",
      selector: options({ auto: "Follow the theme", dark: "Dark", light: "Light" }),
    },
    { name: "tap_action", selector: action("more-info") },
    { name: "hold_action", selector: action("none") },
    { name: "double_tap_action", selector: action("none") },
  ),
];

const LABELS: Record<string, string> = {
  mode: "Shape",
  entity: "Entity",
  entities: "Entities, each with its own options",
  name: "Name",
  scope: "Second part of the name",
  min: "Scale starts at",
  max: "Scale ends at",
  unit: "Unit",
  decimals: "Decimals",
  zones: "Zones",
  show_zones: "Draw the zones on the scale",
  rows: "Rows",
  columns: "Columns in a ring group",
  near: "Near-limit margin",
  footer: "Footer",
  image: "Picture address",
  "picture.entity": "Entity that gives the picture",
  aspect_ratio: "Shape",
  fit: "Fit",
  status: "Write the status over the picture",
  rules: "Other pictures by status or state: rules (YAML)",
  color_scheme: "Colors",
  tap_action: "Tap behavior",
  hold_action: "Hold behavior",
  double_tap_action: "Double-tap behavior",
};

const HELPERS: Record<string, string> = {
  entity: "One sensor. For a group of rings or a comparison, list them under Entities.",
  scope: "Shown after the name. A ring group fills it in with a count when left empty.",
  near: "How close to a target range's edge counts as near the limit, as a share of its width.",
  color_scheme: "Dark and Light use the card's built-in colors in place of the theme's.",
  tap_action:
    "More info opens the reading or row tapped. Navigate makes the whole card one button.",
  image: "A path such as /local/plant.jpg, or an https address.",
  "picture.entity":
    "An entity with a picture of its own, such as an image entity. The picture address stands in when it has none.",
  aspect_ratio: "Width to height, such as 4:3 or 3:4. Empty picks 4:3, or 21:9 on a wide card.",
  rules:
    "Each rule is { image, tone, entity, state }. The first whose conditions hold is shown in place of the picture.",
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function assertConfig(config: RawConfig): void {
  for (const key of ["entities", "rows"] as const) {
    const list = config[key];
    if (list === undefined || list === null) continue;
    if (!Array.isArray(list) || !list.every(isObject)) {
      throw new Error(
        `The form shows ${key} written as a list of { entity: … } entries. This config lists entity ids alone.`,
      );
    }
  }
  if (config.band !== undefined && config.band !== null && !isObject(config.band)) {
    throw new Error("The form shows a target range written as { min, max }.");
  }
  if (config.picture !== undefined && config.picture !== null && !isObject(config.picture)) {
    throw new Error("The form shows a picture written as { image: … }.");
  }
}

/** What Home Assistant asks the card for when it opens the card's editor. */
export function configForm(): ConfigForm {
  return {
    schema: SCHEMA,
    computeLabel: (schema) => LABELS[schema.key ?? schema.name],
    computeHelper: (schema) => HELPERS[schema.key ?? schema.name],
    assertConfig,
  };
}
