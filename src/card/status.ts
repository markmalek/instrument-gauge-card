// What a reading means: a tone, a symbol and a word, from a target band or from zones.
// A status is never a color alone, so every tone comes with a symbol and a word.

import type { Band, Scale } from "./scale";

/** A tone a config may give a zone or a row. */
export type Tone = "ok" | "warn" | "bad" | "info" | "neutral";
/** A tone the card may show: a config's, or `off` for a sensor with no reading. */
export type ShownTone = Tone | "off";

/** Every word the card writes. A config's `labels` replaces any of them. */
export interface Labels {
  in_range: string;
  near_limit: string;
  high: string;
  low: string;
  unavailable: string;
  target_range: string;
  target: string;
  /** `{n}` is the count. */
  out_of_range: string;
  /** `{n}` is the count. */
  near_limits: string;
  /** `{name}` is the first marker's name. */
  versus: string;
}

export const DEFAULT_LABELS: Labels = {
  in_range: "In range",
  near_limit: "Near limit",
  high: "High",
  low: "Low",
  unavailable: "Unavailable",
  target_range: "Target range",
  target: "Target",
  out_of_range: "{n} out of range",
  near_limits: "{n} near limit",
  versus: "vs {name}",
};

/** A zone as the YAML gives it: it ends at `to`; only the last may leave that out. */
export interface ZoneConfig {
  to?: number;
  tone: Tone;
  label?: string;
  /** The zone's own color on the scale, in place of its tone's. */
  color?: string;
}

/** A zone on a scale. `from` and `to` are where it is drawn, inside the scale. */
export interface Zone {
  from: number;
  to: number;
  tone: Tone;
  label: string;
  /** The zone's own color on the scale; its tone's when absent. */
  color?: string;
  /**
   * The value the zone reaches up to, as configured: it may lie beyond the scale, and
   * decides the status. A last zone that gave no `to` has none and takes the rest.
   */
  edge?: number;
}

export interface Status {
  tone: ShownTone;
  symbol: string;
  label: string;
}

const SYMBOL = {
  ok: "●",
  warn: "◆",
  info: "◇",
  low: "▼",
  high: "▲",
  other: "■",
  off: "○",
} as const;

/** The status of a sensor that is missing or whose state is not a number. */
export const offStatus = (label: string): Status => ({ tone: "off", symbol: SYMBOL.off, label });

/**
 * Each zone starts where the one before ended; the last ends with the scale. A zone is
 * drawn only inside the scale, but keeps its own edge for the status: on a 0 to 100
 * scale, a zone up to 150 still holds a reading of 120.
 */
export function resolveZones(zones: ZoneConfig[], scale: Scale): Zone[] {
  let from = scale.min;
  return zones.map((z) => {
    const to = Math.max(from, Math.min(z.to ?? scale.max, scale.max));
    const zone: Zone = { from, to, tone: z.tone, label: z.label ?? "" };
    if (z.to !== undefined) zone.edge = z.to;
    if (z.color !== undefined) zone.color = z.color;
    from = to;
    return zone;
  });
}

/** Low, in range and high zones from a band alone. A side with no room is left out. */
export function bandZones(band: Band, scale: Scale, labels: Labels): Zone[] {
  const lo = Math.max(band.min, scale.min);
  const hi = Math.min(band.max, scale.max);
  const zones: Zone[] = [];
  if (lo > scale.min) zones.push({ from: scale.min, to: lo, tone: "bad", label: labels.low });
  zones.push({ from: lo, to: Math.max(lo, hi), tone: "ok", label: labels.in_range });
  if (hi < scale.max) zones.push({ from: hi, to: scale.max, tone: "bad", label: labels.high });
  return zones;
}

/**
 * Low or high outside the band; near a limit within `near` of the band's width from an
 * edge; in range otherwise. An edge at the end of the scale is not a limit: a reading
 * of 0 on a 0 to 0.3 band has nowhere lower to go.
 */
export function bandStatus(
  value: number,
  band: Band,
  scale: Scale,
  near: number,
  labels: Labels,
): Status {
  if (value < band.min) return { tone: "bad", symbol: SYMBOL.low, label: labels.low };
  if (value > band.max) return { tone: "bad", symbol: SYMBOL.high, label: labels.high };
  const reach = near * (band.max - band.min);
  const nearLow = band.min > scale.min && value - band.min < reach;
  const nearHigh = band.max < scale.max && band.max - value < reach;
  if (nearLow || nearHigh) return { tone: "warn", symbol: SYMBOL.warn, label: labels.near_limit };
  return { tone: "ok", symbol: SYMBOL.ok, label: labels.in_range };
}

/**
 * Which configured zone holds the value: the first whose edge the value does not pass.
 * The last zone takes everything above. -1 with no zones.
 */
export function zoneIndex(value: number, zones: Zone[]): number {
  const found = zones.findIndex((z) => z.edge === undefined || value <= z.edge);
  return found === -1 ? zones.length - 1 : found;
}

/**
 * Which of the zones made from a band (bandZones) holds the value. Both of the band's
 * edges are inside it, as they are for the status. -1 when the value's side has no zone.
 */
export function bandZoneIndex(value: number, band: Band, zones: Zone[]): number {
  const inRange = zones.findIndex((z) => z.tone === "ok");
  if (value < band.min) return inRange - 1;
  if (value > band.max) return inRange + 1 < zones.length ? inRange + 1 : -1;
  return inRange;
}

/** The zone holding the value gives the tone and the word. */
export function zoneStatus(value: number, zones: Zone[]): Status {
  const i = zoneIndex(value, zones);
  const zone = zones[i];
  if (!zone) return { tone: "neutral", symbol: "", label: "" };
  return { tone: zone.tone, symbol: symbolFor(zones, i), label: zone.label };
}

function symbolFor(zones: Zone[], i: number): string {
  const tone = zones[i].tone;
  if (tone === "ok") return SYMBOL.ok;
  if (tone === "warn") return SYMBOL.warn;
  if (tone === "info") return SYMBOL.info;
  if (tone === "neutral") return "";
  // A bad zone points down below every good zone and up above every one.
  const ok = zones.flatMap((z, k) => (z.tone === "ok" ? [k] : []));
  if (!ok.length) return SYMBOL.other;
  if (i < ok[0]) return SYMBOL.low;
  if (i > ok[ok.length - 1]) return SYMBOL.high;
  return SYMBOL.other;
}

/**
 * A label with its `{n}` or `{name}` filled in, everywhere it appears. The value goes
 * in as written: `$&` in a name is text, not an instruction to String.replace.
 */
export const fill = (template: string, key: string, value: string) =>
  template.replaceAll(`{${key}}`, () => value);

/**
 * The status a card with a picture writes over it. One reading: its own status. Several:
 * the card's as a whole, the first of these that applies: how many are out of range,
 * how many are near a limit, that one has no reading, an info reading's own word, or
 * that all is in range. Nothing when no reading has a status to tell.
 */
export function pillFor(readings: { status?: Status }[], labels: Labels): Status | undefined {
  const statuses = readings.flatMap((r) => (r.status ? [r.status] : []));
  if (readings.length <= 1) {
    const only = statuses[0];
    return only && (only.label || only.symbol) ? only : undefined;
  }
  const bad = statuses.filter((status) => status.tone === "bad");
  if (bad.length) {
    const shared = bad.every((status) => status.symbol === bad[0].symbol);
    return {
      tone: "bad",
      symbol: shared && bad[0].symbol ? bad[0].symbol : SYMBOL.other,
      label: fill(labels.out_of_range, "n", String(bad.length)),
    };
  }
  const warn = statuses.filter((status) => status.tone === "warn").length;
  if (warn) {
    return {
      tone: "warn",
      symbol: SYMBOL.warn,
      label: fill(labels.near_limits, "n", String(warn)),
    };
  }
  if (statuses.some((status) => status.tone === "off")) return offStatus(labels.unavailable);
  const info = statuses.find((status) => status.tone === "info");
  if (info) return info;
  if (statuses.some((status) => status.tone === "ok")) {
    return { tone: "ok", symbol: SYMBOL.ok, label: labels.in_range };
  }
  return undefined;
}

const RANK: Record<ShownTone, number> = {
  neutral: 0,
  ok: 1,
  info: 2,
  off: 3,
  warn: 4,
  bad: 5,
};

/**
 * The tone a card shows for all its readings: bad over warn over off over info over ok
 * over neutral. A sensor with no reading outranks the ones that are fine, so the card does
 * not look healthy while part of it is blank.
 */
export function worstTone(tones: ShownTone[]): ShownTone {
  return tones.reduce<ShownTone>((worst, t) => (RANK[t] > RANK[worst] ? t : worst), "neutral");
}
