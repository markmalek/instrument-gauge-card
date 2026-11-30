// The YAML a dashboard gives the card: its shape, its defaults and its checks.
// parseConfig throws a sentence naming the option at fault; Home Assistant shows it
// on the card.

import { DATE_FORMATS, type DateFormat, isPlainColor } from "./format";
import type { Band } from "./scale";
import { DEFAULT_LABELS, type Labels, type Tone, type ZoneConfig } from "./status";

/** The card's name: its custom element tag and the start of its error messages. */
export const TAG = "instrument-gauge-card";

export type Mode = "semicircle" | "ring" | "compare" | "bar";
export type ColorScheme = "auto" | "dark" | "light";
/** What a tap on a reading does. */
export type TapAction = "more-info" | "none";
/** A target range, or `attributes` to read the entity's own `min` and `max`. */
export type BandConfig = Band | "attributes";

export interface EntityConfig {
  entity: string;
  name?: string;
  unit?: string;
  decimals?: number;
  min?: number;
  max?: number;
  band?: BandConfig;
  zones?: ZoneConfig[];
  /** A marker's color on a compare card. */
  color?: string;
}

/** Another entity listed under the gauge. */
export interface RowConfig {
  entity: string;
  name?: string;
  /** Show this attribute instead of the state. */
  attribute?: string;
  unit?: string;
  decimals?: number;
  /** Raw state to the text shown: `{ on: "Generating", off: "Idle" }`. */
  map?: Record<string, string>;
  /** Raw state to a tone: `{ on: "warn" }`. */
  tones?: Record<string, Tone>;
  /** Show a state that holds a date as a date, or as a date and time. */
  format?: DateFormat;
  /** A tone and a word from the row's number: the zone that holds it. No colors. */
  zones?: ZoneConfig[];
  /** `footer` draws the row at the end of the footer line, not as a line of its own. */
  place?: "footer";
}

/** The YAML as written. */
export interface RawConfig {
  type?: string;
  mode?: Mode;
  entity?: string;
  entities?: (string | EntityConfig)[];
  name?: string;
  scope?: string;
  min?: number;
  max?: number;
  band?: BandConfig;
  zones?: ZoneConfig[];
  /** False keeps the zones' words and leaves their bands off the scale. */
  show_zones?: boolean;
  unit?: string;
  decimals?: number;
  rows?: (string | RowConfig)[];
  near?: number;
  labels?: Partial<Labels>;
  columns?: number;
  footer?: string;
  color_scheme?: ColorScheme;
  /** `{ action: more-info }` or `{ action: none }`, as Home Assistant's own cards write it. */
  tap_action?: { action?: string };
}

/** The YAML checked and filled in. */
export interface GaugeConfig {
  mode: Mode;
  entities: EntityConfig[];
  name?: string;
  scope?: string;
  rows: RowConfig[];
  near: number;
  /** Whether zones are drawn on the scale; their words show either way. */
  showZones: boolean;
  labels: Labels;
  columns?: number;
  footer?: string;
  colorScheme: ColorScheme;
  tap: TapAction;
}

const MODES: Mode[] = ["semicircle", "ring", "compare", "bar"];
const TONES: Tone[] = ["ok", "warn", "bad", "info", "neutral"];
const COLOR_SCHEMES: ColorScheme[] = ["auto", "dark", "light"];
const TAP_ACTIONS: TapAction[] = ["more-info", "none"];
const MAX_ENTITIES: Record<Mode, number> = { semicircle: 1, ring: 12, compare: 4, bar: 1 };

/**
 * Whether the card wants a whole section's width: a comparison, or a group of more
 * than two rings. Everything else fits in half of one.
 */
export function isWide(config: GaugeConfig): boolean {
  return config.mode === "compare" || config.entities.length > 2;
}

const fail = (message: string): never => {
  throw new Error(`${TAG}: ${message}`);
};

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function entityId(value: unknown): string {
  if (typeof value !== "string" || !/^[^.\s]+\.[^\s]+$/.test(value)) {
    return fail(`"${JSON.stringify(value)}" is not an entity id`);
  }
  return value;
}

function optionalNumber(value: unknown, what: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  return isNumber(value) ? value : fail(`${what} must be a number`);
}

function optionalText(value: unknown, what: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" || typeof value === "number") return String(value);
  return fail(`${what} must be text`);
}

function decimalsOf(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 6) {
    return fail("decimals must be a whole number from 0 to 6");
  }
  return value as number;
}

function toneOf(value: unknown): Tone {
  return TONES.includes(value as Tone)
    ? (value as Tone)
    : fail(`tone must be one of ${TONES.join(", ")}`);
}

function bandOf(value: unknown): BandConfig | undefined {
  if (value === undefined || value === null) return undefined;
  if (value === "attributes") return value;
  if (!isObject(value) || !isNumber(value.min) || !isNumber(value.max)) {
    return fail('band must be { min, max } or "attributes"');
  }
  if (value.min > value.max) return fail("band min must not be above band max");
  return { min: value.min, max: value.max };
}

function zonesOf(value: unknown): ZoneConfig[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || !value.length) return fail("zones must be a list");
  let last = Number.NEGATIVE_INFINITY;
  return value.map((raw, i) => {
    if (!isObject(raw)) return fail("each zone must be { to, tone, label, color }");
    const zone: ZoneConfig = { tone: toneOf(raw.tone) };
    const label = optionalText(raw.label, "a zone's label");
    if (label !== undefined) zone.label = label;
    const color = optionalText(raw.color, "a zone's color");
    if (color !== undefined) {
      if (!isPlainColor(color)) fail("a zone's color must be a plain CSS color, such as #2dd4bf");
      zone.color = color;
    }
    if (raw.to === undefined || raw.to === null) {
      if (i !== value.length - 1) fail("only the last zone may leave out `to`");
      return zone;
    }
    if (!isNumber(raw.to)) return fail("a zone's `to` must be a number");
    if (raw.to <= last) fail("zones must rise: each `to` above the one before");
    last = raw.to;
    zone.to = raw.to;
    return zone;
  });
}

/** An object without the keys that hold nothing. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

function entityOf(raw: unknown): EntityConfig {
  if (typeof raw === "string") return { entity: entityId(raw) };
  if (!isObject(raw)) return fail(`"${JSON.stringify(raw)}" is not an entity id`);
  return compact({
    entity: entityId(raw.entity),
    name: optionalText(raw.name, "name"),
    unit: optionalText(raw.unit, "unit"),
    decimals: decimalsOf(raw.decimals),
    min: optionalNumber(raw.min, "min"),
    max: optionalNumber(raw.max, "max"),
    band: bandOf(raw.band),
    zones: zonesOf(raw.zones),
    color: optionalText(raw.color, "color"),
  });
}

function recordOf<T>(
  value: unknown,
  what: string,
  each: (v: unknown) => T,
): Record<string, T> | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isObject(value)) return fail(`${what} must be a list of state: value pairs`);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, each(v)]));
}

function formatOf(value: unknown): DateFormat | undefined {
  if (value === undefined || value === null) return undefined;
  return DATE_FORMATS.includes(value as DateFormat)
    ? (value as DateFormat)
    : fail(`a row's format must be one of ${DATE_FORMATS.join(", ")}`);
}

function rowZonesOf(value: unknown): ZoneConfig[] | undefined {
  const zones = zonesOf(value);
  if (zones?.some((zone) => zone.color !== undefined)) fail("a row's zone takes no color");
  return zones;
}

function placeOf(value: unknown): "footer" | undefined {
  if (value === undefined || value === null) return undefined;
  return value === "footer" ? value : fail("a row's place must be footer");
}

function rowOf(raw: unknown): RowConfig {
  if (typeof raw === "string") return { entity: entityId(raw) };
  if (!isObject(raw)) return fail(`"${JSON.stringify(raw)}" is not an entity id`);
  return compact({
    entity: entityId(raw.entity),
    name: optionalText(raw.name, "a row's name"),
    attribute: optionalText(raw.attribute, "a row's attribute"),
    unit: optionalText(raw.unit, "a row's unit"),
    decimals: decimalsOf(raw.decimals),
    map: recordOf(raw.map, "a row's map", (v) => String(v)),
    tones: recordOf(raw.tones, "a row's tones", toneOf),
    format: formatOf(raw.format),
    zones: rowZonesOf(raw.zones),
    place: placeOf(raw.place),
  });
}

function labelsOf(value: unknown): Labels {
  if (value === undefined || value === null) return { ...DEFAULT_LABELS };
  if (!isObject(value)) return fail("labels must be a list of name: text pairs");
  const labels = { ...DEFAULT_LABELS };
  for (const key of Object.keys(DEFAULT_LABELS) as (keyof Labels)[]) {
    const text = optionalText(value[key], `labels.${key}`);
    if (text !== undefined) labels[key] = text;
  }
  return labels;
}

/** A tap opens the entity's more-info dialog unless the config turns that off. */
function tapOf(value: unknown): TapAction {
  if (value === undefined || value === null) return "more-info";
  const action = isObject(value) ? value.action : undefined;
  return TAP_ACTIONS.includes(action as TapAction)
    ? (action as TapAction)
    : fail(`tap_action must be { action: ${TAP_ACTIONS.join(" | ")} }`);
}

/** Check and fill in a dashboard config. Throws with a message Home Assistant shows. */
export function parseConfig(raw: RawConfig | undefined): GaugeConfig {
  if (!raw || typeof raw !== "object") throw new Error(`${TAG} needs a config`);
  if (raw.entities !== undefined && !Array.isArray(raw.entities)) fail("entities must be a list");
  const list = [...(raw.entity ? [raw.entity] : []), ...(raw.entities ?? [])];
  if (!list.length) throw new Error(`${TAG} needs an entity or entities`);

  const mode = raw.mode ?? "ring";
  if (!MODES.includes(mode)) fail(`mode must be one of ${MODES.join(", ")}`);
  if (mode === "semicircle" && list.length > 1) fail("a semicircle shows one entity");
  if (list.length > MAX_ENTITIES[mode]) {
    fail(`a ${mode} card shows at most ${MAX_ENTITIES[mode]} entities`);
  }

  const card = {
    min: optionalNumber(raw.min, "min"),
    max: optionalNumber(raw.max, "max"),
    band: bandOf(raw.band),
    zones: zonesOf(raw.zones),
    unit: optionalText(raw.unit, "unit"),
    decimals: decimalsOf(raw.decimals),
  };
  // Markers on a compare card share one scale, so the card's scale and band always win.
  const shared = mode === "compare";
  const entities = list.map((item) => {
    const own = entityOf(item);
    const merged = compact({
      ...own,
      min: shared ? card.min : (own.min ?? card.min),
      max: shared ? card.max : (own.max ?? card.max),
      band: shared ? card.band : (own.band ?? card.band),
      zones: shared ? card.zones : (own.zones ?? card.zones),
      unit: own.unit ?? card.unit,
      decimals: own.decimals ?? card.decimals,
    });
    if (merged.min !== undefined && merged.max !== undefined && merged.min >= merged.max) {
      fail("min must be below max");
    }
    return merged;
  });

  const near = raw.near ?? 0.1;
  if (!isNumber(near) || near < 0 || near > 0.5) fail("near must be from 0 to 0.5");
  const colorScheme = raw.color_scheme ?? "auto";
  if (!COLOR_SCHEMES.includes(colorScheme)) {
    fail(`color_scheme must be one of ${COLOR_SCHEMES.join(", ")}`);
  }
  const tap = tapOf(raw.tap_action);
  if (raw.rows !== undefined && !Array.isArray(raw.rows)) fail("rows must be a list");
  const rows = (raw.rows ?? []).map(rowOf);
  if (rows.filter((row) => row.place === "footer").length > 1) {
    fail("only one row may be placed in the footer");
  }
  const showZones = raw.show_zones ?? true;
  if (typeof showZones !== "boolean") fail("show_zones must be true or false");
  const columns = raw.columns;
  if (columns !== undefined && (!Number.isInteger(columns) || columns < 1 || columns > 12)) {
    fail("columns must be a whole number from 1 to 12");
  }

  return compact({
    mode,
    entities,
    name: optionalText(raw.name, "name"),
    scope: optionalText(raw.scope, "scope"),
    rows,
    near,
    showZones,
    labels: labelsOf(raw.labels),
    columns,
    footer: optionalText(raw.footer, "footer"),
    colorScheme,
    tap,
  });
}
