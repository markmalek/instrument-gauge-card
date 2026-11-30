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

export interface ConfigForm {
  schema: FormSchema[];
  /** The label for a field; undefined leaves Home Assistant's own. */
  computeLabel: (schema: { name: string }) => string | undefined;
  /** A longer text under a field. */
  computeHelper: (schema: { name: string }) => string | undefined;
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
        },
      },
    },
  }),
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
    {
      name: "tap_action",
      selector: { ui_action: { actions: ["more-info", "none"], default_action: "more-info" } },
    },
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
  color_scheme: "Colors",
  tap_action: "Tap behavior",
};

const HELPERS: Record<string, string> = {
  entity: "One sensor. For a group of rings or a comparison, list them under Entities.",
  scope: "Shown after the name. A ring group fills it in with a count when left empty.",
  near: "How close to a target range's edge counts as near the limit, as a share of its width.",
  color_scheme: "Dark and Light use the card's built-in colors in place of the theme's.",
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
}

/** What Home Assistant asks the card for when it opens the card's editor. */
export function configForm(): ConfigForm {
  return {
    schema: SCHEMA,
    computeLabel: (schema) => LABELS[schema.name],
    computeHelper: (schema) => HELPERS[schema.name],
    assertConfig,
  };
}
