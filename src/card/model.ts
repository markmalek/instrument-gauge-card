// What one card shows, from its config and the entities' current states. Nothing here
// knows about HTML: render.ts draws the model.

import {
  type EntityConfig,
  type GaugeConfig,
  isWide,
  type Mode,
  type PictureConfig,
  type PictureFit,
  type RowConfig,
} from "./config";
import { formatDate, formatNumber, formatSigned, formatTick, humanize, readingOf } from "./format";
import { autoScale, type Band, fraction, type Scale } from "./scale";
import {
  bandStatus,
  fill,
  type Labels,
  offStatus,
  pillFor,
  resolveZones,
  type ShownTone,
  type Status,
  type Tone,
  worstTone,
  type Zone,
  type ZoneConfig,
  zoneStatus,
} from "./status";

/** The part of a Home Assistant state the card reads. */
export interface HaState {
  state: string;
  attributes?: Record<string, unknown>;
}

/** One entity on a gauge. */
export interface Reading {
  /** The entity's id: what a tap on the reading opens. */
  entity: string;
  name: string;
  /** Null when the entity is missing or its state is not a number. */
  value: number | null;
  text: string;
  unit: string;
  scale: Scale;
  /** The value's place on the scale from 0 to 1, or null with no value. */
  t: number | null;
  band?: Band;
  /** The zones to draw. Absent when there are none, or when the config leaves them off. */
  zones?: Zone[];
  /** Absent on a plain gauge: no band and no zones. */
  status?: Status;
  color?: string;
  /** The digits asked for, so the scale's own numbers can match the reading's. */
  decimals?: number;
}

/** Another entity listed under the gauge. */
export interface RowView {
  entity: string;
  name: string;
  text: string;
  tone: Tone;
  symbol: string;
  /** The word of the zone that holds the row's number, written before its value. */
  label?: string;
  /** Set when the row is drawn at the end of the footer line. */
  place?: "footer";
}

/** The picture on top of the card, when there is one to show. */
export interface PictureView {
  src: string;
  /** Width over height. */
  ratio: number;
  fit: PictureFit;
}

/** What a press on the card can reach, from its tap, hold and double tap actions. */
export interface Taps {
  /** Each reading and row names its entity, for an action that opens the one pressed. */
  parts: boolean;
  /** Each reading and row is a button: a tap opens its entity. */
  buttons: boolean;
  /** The whole card is one button: a tap does one thing wherever it lands. */
  card: boolean;
  /** A hold does something, so a long press must not select text or open a menu. */
  hold: boolean;
}

export interface GaugeModel {
  mode: Mode;
  label: string;
  scope?: string;
  /** The worst tone on the card: the header's dot. */
  tone: ShownTone;
  /** What a press on the card can reach. */
  taps: Taps;
  readings: Reading[];
  /** Compare cards: each later marker's difference from the first. */
  deltas: (string | undefined)[];
  rows: RowView[];
  footer?: string;
  /** True when a target band is drawn, so the footer explains its color. */
  legend: boolean;
  /** The language numbers were written in, for the numbers the drawing adds. */
  locale?: string;
  /** Absent with no `picture`, and when none of its addresses can be shown. */
  picture?: PictureView;
  /** The status written over the picture. Only with a picture, and not when turned off. */
  pill?: Status;
}

const NO_VALUE = "—";
const DEFAULT_SCALE: Scale = { min: 0, max: 100 };
const ROW_SYMBOL: Record<Tone, string> = {
  ok: "●",
  warn: "◆",
  bad: "■",
  info: "◇",
  neutral: "",
};

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

function bandOf(entity: EntityConfig, state: HaState | undefined): Band | undefined {
  if (entity.band !== "attributes") return entity.band;
  const min = readingOf(state?.attributes?.min);
  const max = readingOf(state?.attributes?.max);
  return min !== null && max !== null && min <= max ? { min, max } : undefined;
}

/** The entity's own ends where set; the rest from the band, or 0 to 100. */
function scaleOf(entity: EntityConfig, band: Band | undefined): Scale {
  const fallback = band ? autoScale(band) : DEFAULT_SCALE;
  const width = fallback.max - fallback.min;
  let min = entity.min ?? fallback.min;
  let max = entity.max ?? fallback.max;
  // One end set past the other's fallback: keep the set end and the fallback's width.
  if (min >= max) {
    if (entity.max === undefined) max = min + width;
    else min = max - width;
  }
  return { min, max };
}

/** The band and scale every marker of a compare card is placed on. */
type Shared = { band: Band | undefined; scale: Scale };

/**
 * A compare card has one bar, so one band and one scale. `band: attributes` reads the
 * first entity that has the attributes; the scale is the card's, or one around that band.
 */
function sharedFor(config: GaugeConfig, states: Record<string, HaState | undefined>): Shared {
  const band = config.entities.map((e) => bandOf(e, states[e.entity])).find((b) => b !== undefined);
  return { band, scale: scaleOf(config.entities[0], band) };
}

function readingFor(
  entity: EntityConfig,
  state: HaState | undefined,
  config: GaugeConfig,
  locale: string | undefined,
  shared?: Shared,
): Reading {
  const band = shared ? shared.band : bandOf(entity, state);
  const scale = shared ? shared.scale : scaleOf(entity, band);
  const zones = entity.zones ? resolveZones(entity.zones, scale) : undefined;
  const value = readingOf(state?.state);
  const reading: Reading = {
    entity: entity.entity,
    name: entity.name ?? text(state?.attributes?.friendly_name) ?? entity.entity,
    value,
    text: value === null ? NO_VALUE : formatNumber(value, entity.decimals, locale),
    unit: entity.unit ?? text(state?.attributes?.unit_of_measurement) ?? "",
    scale,
    t: value === null ? null : fraction(value, scale),
  };
  if (band) reading.band = band;
  // Zones left off the scale still give the status below; the scale then draws as it
  // would without them, with the band if there is one.
  if (zones && config.showZones) reading.zones = zones;
  if (entity.color) reading.color = entity.color;
  if (entity.decimals !== undefined) reading.decimals = entity.decimals;
  if (value === null) {
    reading.status = offStatus(config.labels.unavailable);
  } else if (zones) {
    reading.status = zoneStatus(value, zones);
  } else if (band) {
    reading.status = bandStatus(value, band, scale, config.near, config.labels);
  }
  return reading;
}

function attributeText(
  value: unknown,
  row: RowConfig,
  unit: string,
  locale: string | undefined,
): string {
  if (Array.isArray(value)) {
    const parts = value.filter((v) => v !== null && v !== undefined && v !== "").map(String);
    return parts.length ? parts.map(humanize).join(", ") : NO_VALUE;
  }
  if (value === undefined || value === null || value === "") return NO_VALUE;
  const n = readingOf(value);
  if (n !== null) return withUnit(formatNumber(n, row.decimals, locale), unit);
  return humanize(String(value));
}

const withUnit = (value: string, unit: string) => (unit ? `${value} ${unit}` : value);

function rowFor(row: RowConfig, state: HaState | undefined, locale: string | undefined): RowView {
  const raw = state?.state;
  const unit =
    row.unit ?? (row.attribute ? "" : (text(state?.attributes?.unit_of_measurement) ?? ""));
  // With `format`, text that holds a date reads as one; anything else is shown as usual.
  const dated = (value: unknown) =>
    row.format && typeof value === "string" ? formatDate(value, row.format, locale) : null;
  let shown: string;
  /** The row's number, when what it shows is one. */
  let amount: number | null = null;
  if (row.attribute) {
    const value = state?.attributes?.[row.attribute];
    amount = Array.isArray(value) ? null : readingOf(value);
    shown = dated(value) ?? attributeText(value, row, unit, locale);
  } else if (raw === undefined) {
    shown = NO_VALUE;
  } else if (row.map && Object.hasOwn(row.map, raw)) {
    shown = row.map[raw];
  } else {
    const n = readingOf(raw);
    amount = n;
    shown =
      dated(raw) ??
      (n === null ? humanize(raw) : withUnit(formatNumber(n, row.decimals, locale), unit));
  }
  // Own keys only: a state named `constructor` must not find the object's own methods.
  const named = raw !== undefined && row.tones && Object.hasOwn(row.tones, raw);
  // A state the row's `tones` names keeps that tone; otherwise its zones decide.
  const zone = !named && amount !== null ? rowZone(amount, row.zones) : undefined;
  const tone: Tone =
    named && row.tones && raw !== undefined ? row.tones[raw] : (zone?.tone ?? "neutral");
  const view: RowView = {
    entity: row.entity,
    name: row.name ?? text(state?.attributes?.friendly_name) ?? row.entity,
    text: shown,
    tone,
    symbol: ROW_SYMBOL[tone],
  };
  if (zone?.label) view.label = zone.label;
  if (row.place) view.place = row.place;
  return view;
}

/** The zone that holds a row's number: the first it does not pass, else the last. */
function rowZone(value: number, zones: ZoneConfig[] | undefined): ZoneConfig | undefined {
  if (!zones?.length) return undefined;
  return zones.find((z) => z.to === undefined || value <= z.to) ?? zones[zones.length - 1];
}

/**
 * A reading's target as the footer writes it: "30 – 60 %". With zones it runs from the
 * start of the first good zone to the end of the last; with a band alone it is the
 * band. Zones win, drawn or not, as they do for the status. Empty with neither.
 */
function targetText(entity: EntityConfig, reading: Reading, locale: string | undefined): string {
  let range: Band | undefined;
  if (entity.zones) {
    const good = resolveZones(entity.zones, reading.scale).filter((z) => z.tone === "ok");
    if (good.length) range = { min: good[0].from, max: good[good.length - 1].to };
  } else {
    range = reading.band;
  }
  if (!range) return "";
  const number = (v: number) => formatTick(v, reading.decimals, locale);
  return withUnit(`${number(range.min)} – ${number(range.max)}`, reading.unit);
}

/** A ring group says how many readings are out of range, or else how many are close. */
function groupScope(readings: Reading[], labels: Labels): string | undefined {
  const bad = readings.filter((r) => r.status?.tone === "bad").length;
  if (bad) return fill(labels.out_of_range, "n", String(bad));
  const near = readings.filter((r) => r.status?.tone === "warn").length;
  return near ? fill(labels.near_limits, "n", String(near)) : undefined;
}

/** A wide card's picture is wide, so it does not take the card's whole height. */
export const WIDE_RATIO = 21 / 9;
/** A picture's shape, width over height, when the config gives none. */
export const RATIO = 4 / 3;

/**
 * The address of the picture to show: the first that has not failed to load, of each
 * rule that matches in order, the entity's own picture, and `image`. A rule's tone is
 * matched against the status the pill would show; its states against its entity's state.
 */
function pictureAddress(
  picture: PictureConfig,
  tone: ShownTone | undefined,
  states: Record<string, HaState | undefined>,
  failed: ReadonlySet<string> | undefined,
): string | undefined {
  const matching = picture.rules.filter((rule) => {
    if (rule.tones && !(tone && rule.tones.includes(tone))) return false;
    if (!rule.entity) return true;
    const state = states[rule.entity]?.state;
    return state !== undefined && (rule.states ?? []).includes(state);
  });
  const own = picture.entity ? text(states[picture.entity]?.attributes?.entity_picture) : undefined;
  return [...matching.map((rule) => rule.image), own, picture.image].find(
    (address): address is string => address !== undefined && !failed?.has(address),
  );
}

/**
 * The model one card draws, from its config and the current states. `failed` holds the
 * picture addresses that did not load: they are passed over.
 */
export function buildModel(
  config: GaugeConfig,
  states: Record<string, HaState | undefined>,
  locale?: string,
  failed?: ReadonlySet<string>,
): GaugeModel {
  const shared = config.mode === "compare" ? sharedFor(config, states) : undefined;
  const readings = config.entities.map((e) =>
    readingFor(e, states[e.entity], config, locale, shared),
  );
  const rows = config.rows.map((r) => rowFor(r, states[r.entity], locale));
  const first = readings[0];
  const deltas = readings.map((r, i) => {
    if (config.mode !== "compare" || i === 0 || r.value === null || first.value === null) {
      return undefined;
    }
    const diff = formatSigned(r.value - first.value, config.entities[i].decimals, locale);
    return `${diff} ${fill(config.labels.versus, "name", first.name)}`;
  });
  const pill = config.picture ? pillFor(readings, config.labels) : undefined;
  // A rule reads the status itself: one reading's own, which may have no word for the
  // pill to say, or for several the card's as a whole.
  const tone = readings.length === 1 ? first.status?.tone : pill?.tone;
  const src = config.picture ? pictureAddress(config.picture, tone, states, failed) : undefined;
  const pictured = config.picture !== undefined && src !== undefined;
  // A group's count is in the header's scope. With a picture it is in the pill, or in
  // the scope when the pill is turned off, for a comparison as for rings.
  const counted = pictured
    ? !config.picture?.status && readings.length > 1
    : config.mode === "ring" && readings.length > 1;
  const scope = config.scope ?? (counted ? groupScope(readings, config.labels) : undefined);

  const model: GaugeModel = {
    mode: config.mode,
    label: config.name ?? first.name,
    tone: worstTone([
      ...readings.flatMap((r) => (r.status ? [r.status.tone] : [])),
      ...rows.map((r) => r.tone),
    ]),
    readings,
    deltas,
    rows,
    taps: tapsOf(config),
    legend: readings.some((r) => r.band !== undefined && r.zones === undefined),
  };
  if (scope) model.scope = scope;
  if (config.footer) {
    const footer = config.footer.includes("{target}")
      ? fill(config.footer, "target", targetText(config.entities[0], first, locale)).trim()
      : config.footer;
    if (footer) model.footer = footer;
  }
  if (locale) model.locale = locale;
  if (config.picture && src !== undefined) {
    model.picture = {
      src,
      ratio: config.picture.aspectRatio ?? (isWide(config) ? WIDE_RATIO : RATIO),
      fit: config.picture.fit,
    };
    if (config.picture.status && pill) model.pill = pill;
  }
  return model;
}

function tapsOf(config: GaugeConfig): Taps {
  const { tap, hold, double_tap } = config.actions;
  return {
    parts: [tap, hold, double_tap].some((a) => a.action === "more-info"),
    buttons: tap.action === "more-info",
    card: tap.action === "navigate",
    hold: hold.action !== "none",
  };
}
