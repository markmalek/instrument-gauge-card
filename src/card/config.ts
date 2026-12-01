// The YAML a dashboard gives the card: its shape, its defaults and its checks.
// parseConfig throws a sentence naming the option at fault; Home Assistant shows it
// on the card.

import { DATE_FORMATS, type DateFormat, isPictureAddress, isPlainColor } from "./format";
import type { Band } from "./scale";
import { DEFAULT_LABELS, type Labels, type ShownTone, type Tone, type ZoneConfig } from "./status";

/** The card's name: its custom element tag and the start of its error messages. */
export const TAG = "instrument-gauge-card";

export type Mode = "semicircle" | "ring" | "compare" | "bar";
export type ColorScheme = "auto" | "dark" | "light";
/** The ways to press the card. */
export type Gesture = "tap" | "hold" | "double_tap";
/**
 * What a press does: open the dialog of the entity pressed, go to another view or
 * dashboard, or nothing.
 */
export type CardAction =
  | { action: "more-info" }
  | { action: "navigate"; path: string; replace: boolean }
  | { action: "none" };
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

export type PictureFit = "cover" | "contain";

/** Another picture, shown while every condition the rule gives holds. */
export interface PictureRule {
  image: string;
  /** The card's status tone must be one of these. */
  tones?: ShownTone[];
  /** This entity's state must be one of `states`. */
  entity?: string;
  states?: string[];
}

/** A picture on top of the card. */
export interface PictureConfig {
  /** A fixed picture's address. */
  image?: string;
  /** An entity whose own picture is shown; `image` stands in when it has none. */
  entity?: string;
  /** Width over height. Without it the card picks by its own width. */
  aspectRatio?: number;
  fit: PictureFit;
  /** Whether the status is written over the picture. */
  status: boolean;
  rules: PictureRule[];
}

/** A picture rule as the YAML gives it. */
export interface RawPictureRule {
  image?: string;
  tone?: string | string[];
  entity?: string;
  state?: string | number | boolean | (string | number | boolean)[];
}

/** A picture as the YAML gives it; text alone is its `image`. */
export interface RawPicture {
  image?: string;
  entity?: string;
  aspect_ratio?: string | number;
  fit?: string;
  status?: boolean;
  rules?: RawPictureRule[];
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
  /** Home Assistant's action shape, as its own cards write it. */
  tap_action?: RawAction;
  hold_action?: RawAction;
  double_tap_action?: RawAction;
  picture?: string | RawPicture;
}

/** `{ action: navigate, navigation_path: /lovelace/plants }`, `{ action: none }` and so on. */
export interface RawAction {
  action?: string;
  navigation_path?: string;
  navigation_replace?: boolean;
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
  /** What each way of pressing the card does. */
  actions: Record<Gesture, CardAction>;
  picture?: PictureConfig;
}

const MODES: Mode[] = ["semicircle", "ring", "compare", "bar"];
const TONES: Tone[] = ["ok", "warn", "bad", "info", "neutral"];
const COLOR_SCHEMES: ColorScheme[] = ["auto", "dark", "light"];
const ACTIONS: CardAction["action"][] = ["more-info", "navigate", "none"];
const RULE_TONES: ShownTone[] = [...TONES, "off"];
const FITS: PictureFit[] = ["cover", "contain"];
const MAX_RULES = 50;
const MIN_RATIO = 0.2;
const MAX_RATIO = 5;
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

function addressOf(value: unknown, what: string): string {
  return typeof value === "string" && isPictureAddress(value)
    ? value
    : fail(`${what} must be a path or an https address`);
}

/** `4:3`, `4/3`, `4x3` or a number: width over height. */
function aspectOf(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  let ratio = Number.NaN;
  if (typeof value === "number") ratio = value;
  else if (typeof value === "string") {
    const parts = /^\s*(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)\s*$/i.exec(value);
    ratio = parts ? Number(parts[1]) / Number(parts[2]) : Number(value.trim() || Number.NaN);
  }
  // Past these the frame is a hair, or taller than any screen.
  return Number.isFinite(ratio) && ratio >= MIN_RATIO && ratio <= MAX_RATIO
    ? ratio
    : fail("picture.aspect_ratio must be a shape such as 4:3, from 1:5 to 5:1");
}

/** One value or a list of them, as a list. */
const listOf = (value: unknown): unknown[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];

/** A state as text. YAML reads a bare `on` or `off` as true or false. */
function stateText(value: unknown): string {
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return fail("a picture rule's state must be text");
}

function ruleOf(raw: unknown): PictureRule {
  if (!isObject(raw)) return fail("each picture rule must be { image, tone, entity, state }");
  const image = addressOf(raw.image, "a picture rule's image");
  const tones = listOf(raw.tone).map((written) => {
    // YAML reads a bare `off` as false.
    const tone = written === false ? "off" : written;
    return RULE_TONES.includes(tone as ShownTone)
      ? (tone as ShownTone)
      : fail(`a picture rule's tone must be one of ${RULE_TONES.join(", ")}`);
  });
  const entity = raw.entity === undefined || raw.entity === null ? undefined : entityId(raw.entity);
  const states = listOf(raw.state).map(stateText);
  // An entity with no state to match, or a state with no entity, is half a condition.
  if (Boolean(entity) !== states.length > 0 || (!tones.length && !entity)) {
    fail("a picture rule needs a tone or an entity with a state");
  }
  return compact({
    image,
    tones: tones.length ? tones : undefined,
    entity,
    states: states.length ? states : undefined,
  });
}

/** Text an option holds, or undefined when it is missing or was emptied in the form. */
const filled = (value: unknown): unknown =>
  value === undefined || value === null || value === "" ? undefined : value;

/**
 * The picture, or undefined for none. A picture with no image, no entity and no rules
 * is none: the form's Picture group can hold only a fit or a status, or an address that
 * was emptied, and that must not be an error on the card.
 */
function pictureOf(value: unknown): PictureConfig | undefined {
  if (filled(value) === undefined) return undefined;
  const raw = typeof value === "string" ? { image: value } : value;
  if (!isObject(raw)) return fail("picture must be an address or a list of options");
  if (raw.rules !== undefined && raw.rules !== null && !Array.isArray(raw.rules)) {
    fail("picture.rules must be a list");
  }
  const rules = ((raw.rules as unknown[] | undefined) ?? []).map(ruleOf);
  if (rules.length > MAX_RULES) fail(`picture.rules holds at most ${MAX_RULES} rules`);
  const fit = raw.fit ?? "cover";
  if (!FITS.includes(fit as PictureFit)) fail("picture.fit must be cover or contain");
  const status = raw.status ?? true;
  if (typeof status !== "boolean") fail("picture.status must be true or false");
  const image = filled(raw.image);
  const entity = filled(raw.entity);
  const picture = compact({
    image: image === undefined ? undefined : addressOf(image, "picture.image"),
    entity: entity === undefined ? undefined : entityId(entity),
    aspectRatio: aspectOf(filled(raw.aspect_ratio)),
    fit: fit as PictureFit,
    status: status as boolean,
    rules,
  });
  return picture.image || picture.entity || rules.length ? picture : undefined;
}

/**
 * One of the card's actions. Left out, a tap opens the entity's dialog and a hold or a
 * double tap does nothing, as on Home Assistant's own cards. Keys the card does not use
 * are left alone, so a config Home Assistant's action editor wrote is accepted.
 */
function actionOf(value: unknown, key: string, absent: "more-info" | "none"): CardAction {
  if (value === undefined || value === null) return { action: absent };
  const action = isObject(value) ? value.action : undefined;
  if (!ACTIONS.includes(action as CardAction["action"])) {
    return fail(`${key} must be { action: ${ACTIONS.join(" | ")} }`);
  }
  if (action !== "navigate") return { action: action as "more-info" | "none" };
  const raw = value as Record<string, unknown>;
  const path = typeof raw.navigation_path === "string" ? raw.navigation_path.trim() : "";
  if (!path) {
    return fail(`${key} with action navigate needs a navigation_path, such as /lovelace/plants`);
  }
  const replace = raw.navigation_replace ?? false;
  if (typeof replace !== "boolean") fail(`${key}'s navigation_replace must be true or false`);
  return { action: "navigate", path, replace: replace as boolean };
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
  const actions = {
    tap: actionOf(raw.tap_action, "tap_action", "more-info"),
    hold: actionOf(raw.hold_action, "hold_action", "none"),
    double_tap: actionOf(raw.double_tap_action, "double_tap_action", "none"),
  };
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
    actions,
    picture: pictureOf(raw.picture),
  });
}
