// The model as the card's HTML. Everything here returns text: the element writes it
// into its shadow root. Shapes carry classes and tones, and styles.ts colors them. The
// only colors written here are the ones a config gives a marker or a zone, each checked
// to be a plain CSS color first.
//
// Every string that came from the YAML or from Home Assistant goes through esc().

import { esc, formatTick, isPlainColor } from "./format";
import type { Frames } from "./frames";
import type { GaugeModel, Reading, RowView, Taps } from "./model";
import { fraction, RING, ringArc, ringPoint, SEMI, semiArc, semiPoint, xy } from "./scale";
import {
  bandZoneIndex,
  bandZones,
  type Labels,
  type ShownTone,
  type Status,
  type Zone,
  zoneIndex,
} from "./status";

/** The gap between neighboring zone segments, as a fraction of the scale. */
const GAP = 0.006;
/** Below this the arc to the value would be a speck; the dot alone marks the spot. */
const MIN_ARC = 0.004;
const TICK_RADIUS = 136;
const NEEDLE_RADIUS = 96;

const symbolSpan = (symbol: string) =>
  symbol ? `<span aria-hidden="true">${esc(symbol)}</span> ` : "";

function statusHtml(status: Status | undefined): string {
  if (!status) return "";
  return `<span class="gc-status" data-tone="${status.tone}">${symbolSpan(status.symbol)}${esc(status.label)}</span>`;
}

/** "Free chlorine 5.95 ppm, High": what a screen reader says for one gauge. */
function spoken(name: string, r: Reading): string {
  const value = r.unit ? `${r.text} ${r.unit}` : r.text;
  return esc(`${name} ${value}${r.status ? `, ${r.status.label}` : ""}`);
}

/**
 * What makes a part open its entity: the entity's id for the element, and, when a tap
 * opens it, a button's role, place in the tab order and name for the keyboard and a
 * screen reader. `label` is already escaped. Empty when no action opens a part.
 */
function tap(entity: string, label: string, taps: Taps): string {
  if (!taps.parts) return "";
  const id = ` data-entity="${esc(entity)}"`;
  return taps.buttons ? `${id} role="button" tabindex="0" aria-label="${label}"` : id;
}

/** Marks a part whose sensor has no reading, so the card can gray it. */
const off = (r: Reading) => (r.value === null ? ' data-off="true"' : "");

/** A zone's own color, set as the tone color its shape draws with; empty without one. */
function zoneColor(zone: Zone): string {
  return zone.color && isPlainColor(zone.color) ? `--gc-tone:${zone.color}` : "";
}

/** Zone segments with a gap between neighbors. A zone with no room is left out. */
function segments(
  zones: Zone[],
  r: Reading,
  arc: (t0: number, t1: number) => string,
  active: number,
): string {
  return zones
    .map((zone, i) => {
      const t0 = fraction(zone.from, r.scale) + (i > 0 ? GAP : 0);
      const t1 = fraction(zone.to, r.scale) - (i < zones.length - 1 ? GAP : 0);
      if (t1 <= t0) return "";
      const on = i === active ? ' data-on="true"' : "";
      const own = zoneColor(zone);
      return `<path class="gc-seg" data-tone="${zone.tone}"${on}${own ? ` style="${own}"` : ""} d="${arc(t0, t1)}"/>`;
    })
    .join("");
}

function header(model: GaugeModel): string {
  const scope = model.scope
    ? `<span class="gc-sep" aria-hidden="true">/</span><span class="gc-scope">${esc(model.scope)}</span>`
    : "";
  return `<div class="gc-head"><span class="gc-dot" aria-hidden="true"></span><span class="gc-label">${esc(model.label)}</span>${scope}</div>`;
}

/**
 * The picture on top of a card, with the status over it. Up to two pictures are drawn,
 * one over the other: the front one shows, and a new one loads behind it (frames.ts).
 * On a card with one reading a press on the picture opens that reading; the reading
 * itself stays the button a keyboard reaches.
 */
function picture(model: GaugeModel, frames: Frames | undefined): string {
  const view = model.picture;
  if (!view) return "";
  const held: Frames = frames ?? { a: view.src, front: "a", ready: { a: false, b: false } };
  const images = (["a", "b"] as const)
    .map((slot) => {
      const src = held[slot];
      if (!src) return "";
      const front = held.front === slot ? ' data-front="true"' : "";
      return `<img class="gc-img gc-img-${slot}" data-fit="${view.fit}"${front} src="${esc(src)}" alt="">`;
    })
    .join("");
  const pill = model.pill
    ? `<span class="gc-pill" data-tone="${model.pill.tone}">${symbolSpan(model.pill.symbol)}${esc(model.pill.label)}</span>`
    : "";
  const opens =
    model.taps.parts && model.readings.length === 1
      ? ` data-entity="${esc(model.readings[0].entity)}"`
      : "";
  return `<div class="gc-picture" style="aspect-ratio:${view.ratio.toFixed(4)}"${opens}>${images}${pill}</div>`;
}

/**
 * The line under a picture, in the header's place: the card's name, its scope, and on a
 * dial or a bar the value. The status follows the value only when no pill holds it.
 */
function title(model: GaugeModel): string {
  const scope = model.scope ? `<span class="gc-title-scope">${esc(model.scope)}</span>` : "";
  let value = "";
  let gone = "";
  if (model.mode === "semicircle" || model.mode === "bar") {
    const r = model.readings[0];
    const unit = r.unit ? `<span class="gc-unit">${esc(r.unit)}</span>` : "";
    const status = model.pill ? "" : statusHtml(r.status);
    // Hidden from a screen reader: the reading's own button already says the value.
    value = `<span class="gc-title-value" aria-hidden="true"><span class="gc-value">${esc(r.text)}</span>${unit}${status}</span>`;
    gone = off(r);
  }
  return `<div class="gc-title"${gone}><span class="gc-title-name">${esc(model.label)}</span>${scope}${value}</div>`;
}

function semicircle(model: GaugeModel, labels: Labels): string {
  const r = model.readings[0];
  const zones = r.zones ?? (r.band ? bandZones(r.band, r.scale, labels) : undefined);
  const tone: ShownTone = r.status?.tone ?? "neutral";
  const number = (v: number) => formatTick(v, r.decimals, model.locale, r.scale.min < 0);

  let arcs: string;
  if (zones) {
    // The lit segment comes from the rule that gave the status, so the two agree.
    let lit = -1;
    if (r.value !== null) {
      lit = r.zones
        ? zoneIndex(r.value, zones)
        : r.band
          ? bandZoneIndex(r.value, r.band, zones)
          : -1;
    }
    arcs = segments(zones, r, semiArc, lit);
  } else {
    arcs = `<path class="gc-track" d="${semiArc(0, 1)}"/>`;
    if (r.t !== null && r.t > MIN_ARC) {
      arcs += `<path class="gc-glow" d="${semiArc(0, r.t)}"/><path class="gc-arc" d="${semiArc(0, r.t)}"/>`;
    }
  }

  const edges = zones ? zones.slice(0, -1).map((z) => z.to) : [];
  const ticks = [...new Set([r.scale.min, ...edges, r.scale.max])]
    .map((v) => {
      const [x, y] = semiPoint(fraction(v, r.scale), TICK_RADIUS);
      return `<text class="gc-tick" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${esc(number(v))}</text>`;
    })
    .join("");

  let needle = "";
  if (r.t !== null) {
    const [nx, ny] = semiPoint(r.t, NEEDLE_RADIUS);
    const [dx, dy] = semiPoint(r.t);
    needle =
      `<line class="gc-needle" x1="${SEMI.cx}" y1="${SEMI.cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}"/>` +
      `<circle class="gc-halo" data-tone="${tone}" cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="9"/>` +
      `<circle class="gc-tip" cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="4"/>` +
      `<circle class="gc-hub" cx="${SEMI.cx}" cy="${SEMI.cy}" r="6"/>`;
  }

  const words = zones
    ?.map((z) => z.label)
    .filter(Boolean)
    .join(" · ");
  const unit = r.unit ? `<span class="gc-unit">${esc(r.unit)}</span>` : "";
  const said = spoken(model.label, r);
  // Under a picture the value is on the name line and the status over the picture.
  const hero = model.picture
    ? ""
    : `<div class="gc-hero"><div class="gc-hero-main"><span class="gc-value">${esc(r.text)}</span>${unit}${statusHtml(r.status)}</div>` +
      `${words ? `<span class="gc-zones">${esc(words)}</span>` : ""}</div>`;
  return (
    `<div class="gc-dial"${tap(r.entity, said, model.taps)}${off(r)}>` +
    `<svg class="gc-semi" viewBox="0 0 ${SEMI.width} ${SEMI.height}" role="img" aria-label="${said}">${arcs}${ticks}${needle}</svg>` +
    `${hero}</div>`
  );
}

/** The number inside a ring shrinks as it gets longer, so "1,234.5" still fits. */
function ringFontSize(text: string): number {
  if (text.length <= 4) return 24;
  if (text.length === 5) return 22;
  if (text.length === 6) return 19;
  return 16;
}

/**
 * One ring. `named` writes the reading's name under it, and `told` its status: a ring
 * alone under a picture has its name beside the picture and its status over it.
 */
function ring(r: Reading, padStatus: boolean, taps: Taps, named = true, told = true): string {
  const tone: ShownTone = r.status?.tone ?? "neutral";
  let shapes = `<path class="gc-track" d="${ringArc(0, 1)}"/>`;
  if (r.zones) {
    shapes += segments(r.zones, r, ringArc, -1);
  } else if (r.band) {
    const t0 = fraction(r.band.min, r.scale);
    const t1 = fraction(r.band.max, r.scale);
    if (t1 > t0) shapes += `<path class="gc-seg" data-tone="ok" d="${ringArc(t0, t1)}"/>`;
  }
  if (r.t !== null) {
    if (r.t > MIN_ARC) {
      shapes += `<path class="gc-glow" d="${ringArc(0, r.t)}"/><path class="gc-arc" d="${ringArc(0, r.t)}"/>`;
    }
    const [cx, cy] = xy(ringPoint(r.t)).split(",");
    shapes +=
      `<circle class="gc-halo" data-tone="${tone}" cx="${cx}" cy="${cy}" r="9"/>` +
      `<circle class="gc-dotmark" data-tone="${tone}" cx="${cx}" cy="${cy}" r="4.5"/>`;
  }
  const y = r.unit ? 75 : 80;
  shapes += `<text class="gc-num" x="${RING.cx}" y="${y}" text-anchor="middle" font-size="${ringFontSize(r.text)}">${esc(r.text)}</text>`;
  if (r.unit) {
    shapes += `<text class="gc-numunit" x="${RING.cx}" y="93" text-anchor="middle">${esc(r.unit)}</text>`;
  }
  // In a group, a ring with no status keeps the line's height so the names line up.
  const status = r.status
    ? statusHtml(r.status)
    : padStatus
      ? '<span class="gc-nostatus"></span>'
      : "";
  const said = spoken(r.name, r);
  return (
    `<div class="gc-ring"${tap(r.entity, said, taps)}${off(r)}><svg viewBox="0 0 ${RING.size} ${RING.size}" role="img" aria-label="${said}">${shapes}</svg>` +
    `${named ? `<span class="gc-name">${esc(r.name)}</span>` : ""}${told ? status : ""}</div>`
  );
}

function rings(model: GaugeModel, columns: number | undefined): string {
  const padStatus = model.readings.some((r) => r.status);
  const grid = columns ? ` style="grid-template-columns:repeat(${columns}, minmax(0, 1fr))"` : "";
  const alone = model.picture !== undefined && model.readings.length === 1;
  const each = model.readings.map((r) =>
    ring(r, padStatus, model.taps, !alone, !alone || !model.pill),
  );
  return `<div class="gc-rings" data-count="${model.readings.length}"${grid}>${each.join("")}</div>`;
}

/** A color from the YAML, kept only if it is a plain CSS color and nothing more. */
function safeColor(color: string | undefined): string {
  return color && isPlainColor(color) ? `;color:${color}` : "";
}

const percent = (t: number) => `${(t * 100).toFixed(2)}%`;

/**
 * The room a number under the bar needs, as a share of the bar. An edge closer than
 * this to an end, or to the edge before it, would print over that number.
 */
const EDGE_ROOM = 0.08;

/** Where zones end inside the bar, leaving out any edge with no room for its number. */
function edgesOf(zones: Zone[], scale: Reading["scale"]): { value: number; t: number }[] {
  const kept: { value: number; t: number }[] = [];
  for (const zone of zones.slice(0, -1)) {
    const t = fraction(zone.to, scale);
    const after = kept.length ? kept[kept.length - 1].t : 0;
    if (t - after >= EDGE_ROOM && 1 - t >= EDGE_ROOM) kept.push({ value: zone.to, t });
  }
  return kept;
}

/**
 * The zones as bands along a bar, each in its tone's color or its own. Neighbors keep a
 * hair of the track between them. A zone with no room is left out. `lit` is the zone
 * that holds the value on a bar with one reading; a comparison lights none.
 */
function zoneBands(zones: Zone[], scale: Reading["scale"], lit = -1): string {
  const bands = zones
    .map((zone, i) => {
      const t0 = fraction(zone.from, scale);
      const t1 = fraction(zone.to, scale);
      if (t1 <= t0) return "";
      const first = i === 0 ? ' data-first="true"' : "";
      const on = i === lit ? ' data-on="true"' : "";
      const own = zoneColor(zone);
      return `<div class="gc-bar-zone" data-tone="${zone.tone}"${on}${first} style="left:${percent(t0)};width:${percent(t1 - t0)}${own ? `;${own}` : ""}"></div>`;
    })
    .join("");
  return `<div class="gc-bar-zones" aria-hidden="true">${bands}</div>`;
}

/**
 * A bar with what is written under it: the zones or the band, the markers, the ends of
 * the scale and where each zone ends. `first` gives the scale, the zones and the band;
 * `said` names the readings for someone who cannot see the bar.
 */
function barBlock(
  first: Reading,
  markers: string,
  said: string,
  labels: Labels,
  locale: string | undefined,
  lit = -1,
): string {
  const { scale, zones } = first;
  // Zones win over a band, here as on a dial.
  const band = zones ? undefined : first.band;
  const number = (v: number) => formatTick(v, first.decimals, locale);

  let bar = "";
  if (zones) bar += zoneBands(zones, scale, lit);
  if (band) {
    const t0 = fraction(band.min, scale);
    const t1 = fraction(band.max, scale);
    bar += `<div class="gc-band" style="left:${percent(t0)};width:${percent(t1 - t0)}"></div>`;
  }
  bar += markers;

  const target = band ? `${labels.target} ${number(band.min)} – ${number(band.max)}` : "";
  // What the bands mean, for a reader who cannot see them: "Dry 0 – 30, Damp 30 – 45".
  const ranges = (zones ?? [])
    .filter((z) => z.label && z.to > z.from)
    .map((z) => `${z.label} ${number(z.from)} – ${number(z.to)}`)
    .join(", ");
  const label = esc(
    [said, `${number(scale.min)} – ${number(scale.max)}`, target, ranges]
      .filter(Boolean)
      .join("; "),
  );
  // Under the bar: the ends of the scale and, between them, where each zone ends.
  const edges = edgesOf(zones ?? [], scale)
    .map((e) => `<span class="gc-edge" style="left:${percent(e.t)}">${esc(number(e.value))}</span>`)
    .join("");
  return (
    `<div class="gc-compare"><div class="gc-bar" role="img" aria-label="${label}">${bar}</div>` +
    `<div class="gc-ends"><span>${esc(number(scale.min))}</span>${target ? `<span>${esc(target)}</span>` : ""}${edges}<span>${esc(number(scale.max))}</span></div></div>`
  );
}

function compare(model: GaugeModel, labels: Labels): string {
  const panels = model.readings
    .map((r, i) => {
      const delta = model.deltas[i];
      const unit = [
        r.unit ? esc(r.unit) : "",
        delta ? `<span class="gc-delta">${esc(delta)}</span>` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const color = safeColor(r.color);
      const swatch = `<span class="gc-swatch" data-series="${i + 1}"${color ? ` style="${color.slice(1)}"` : ""} aria-hidden="true"></span>`;
      return (
        `<div class="gc-panel"${tap(r.entity, spoken(r.name, r), model.taps)}${off(r)}><span class="gc-panel-name">${swatch}${esc(r.name)}</span>` +
        `<span class="gc-value">${esc(r.text)}</span>` +
        `${unit ? `<span class="gc-panel-unit">${unit}</span>` : ""}${statusHtml(r.status)}</div>`
      );
    })
    .join("");
  const markers = model.readings
    .map((r, i) =>
      r.t === null
        ? ""
        : `<div class="gc-marker" data-series="${i + 1}" style="left:${percent(r.t)}${safeColor(r.color)}"></div>`,
    )
    .join("");
  const said = model.readings.map((r) => `${r.name} ${r.text}`).join(", ");
  return (
    `<div class="gc-panels">${panels}</div>` +
    barBlock(model.readings[0], markers, said, labels, model.locale)
  );
}

/** One sensor on a bar: its value and status, then the bar with the value's zone lit. */
function bar(model: GaugeModel, labels: Labels): string {
  const r = model.readings[0];
  const lit = r.value !== null && r.zones ? zoneIndex(r.value, r.zones) : -1;
  const marker =
    r.t === null
      ? ""
      : `<div class="gc-marker gc-marker-solo" style="left:${percent(r.t)}${safeColor(r.color)}"></div>`;
  const unit = r.unit ? `<span class="gc-unit">${esc(r.unit)}</span>` : "";
  return (
    `<div class="gc-solo"${tap(r.entity, spoken(model.label, r), model.taps)}${off(r)}>` +
    `${model.picture ? "" : `<div class="gc-hero-main"><span class="gc-value">${esc(r.text)}</span>${unit}${statusHtml(r.status)}</div>`}` +
    `${barBlock(r, marker, `${model.label} ${r.text}`, labels, model.locale, lit)}</div>`
  );
}

/** A row's value with its zone's word before it: "Low · 1.1 V". */
const rowText = (r: RowView) => (r.label ? `${r.label} · ${r.text}` : r.text);

function rows(all: RowView[], taps: Taps): string {
  const list = all.filter((r) => r.place !== "footer");
  if (!list.length) return "";
  const each = list
    .map(
      (r) =>
        `<div class="gc-row"${tap(r.entity, esc(`${r.name} ${rowText(r)}`), taps)}><span class="gc-row-name">${esc(r.name)}</span>` +
        `<span class="gc-row-value" data-tone="${r.tone}">${symbolSpan(r.symbol)}${esc(rowText(r))}</span></div>`,
    )
    .join("");
  return `<div class="gc-rows">${each}</div>`;
}

/** The row placed in the footer: its name and value, or its zone's word in the name's place. */
function footerRow(model: GaugeModel): string {
  const r = model.rows.find((row) => row.place === "footer");
  if (!r) return "";
  const said = esc(`${r.name} ${rowText(r)}`);
  const shown = r.label ? rowText(r) : `${r.name} ${r.text}`;
  return `<span class="gc-foot-row" data-tone="${r.tone}"${tap(r.entity, said, model.taps)}>${symbolSpan(r.symbol)}${esc(shown)}</span>`;
}

function footer(model: GaugeModel, labels: Labels): string {
  const row = footerRow(model);
  if (!model.footer && !model.legend && !row) return "";
  const legend = model.legend
    ? `<span class="gc-legend"><span class="gc-legend-swatch" aria-hidden="true"></span>${esc(labels.target_range)}</span>`
    : "";
  const text = model.footer ? `<span class="gc-foot-text">${esc(model.footer)}</span>` : "";
  return `<div class="gc-foot">${legend}${text}${row}</div>`;
}

/**
 * The card's whole HTML. `columns` fixes a ring group's columns; without it they wrap.
 * `frames` are the pictures the card holds; without them it is the model's picture alone.
 */
export function renderCard(
  model: GaugeModel,
  labels: Labels,
  columns?: number,
  frames?: Frames,
): string {
  const body =
    model.mode === "semicircle"
      ? semicircle(model, labels)
      : model.mode === "compare"
        ? compare(model, labels)
        : model.mode === "bar"
          ? bar(model, labels)
          : rings(model, columns);
  const top = model.picture ? `${picture(model, frames)}${title(model)}` : header(model);
  // A card whose tap goes elsewhere is one button, named by what it shows.
  const pressed =
    (model.taps.card ? ' role="button" tabindex="0"' : "") +
    (model.taps.hold ? ' data-hold="true"' : "");
  return (
    `<div class="gc" data-mode="${model.mode}" data-tone="${model.tone}"${model.picture ? ' data-picture="true"' : ""}${pressed}>` +
    `${top}${body}${rows(model.rows, model.taps)}${footer(model, labels)}</div>`
  );
}
