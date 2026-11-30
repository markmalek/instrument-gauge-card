// Where a value sits on a scale, and the arcs that draw it.
//
// Two shapes share the idea of a fraction `t` from 0 (the scale's low end) to 1 (its
// high end): the semicircle, which runs from the left over the top to the right, and
// the ring, which sweeps 270 degrees clockwise from the lower left to the lower right.

export type Scale = { min: number; max: number };
export type Band = { min: number; max: number };

/** The semicircle's box and arc, in its SVG's units. */
export const SEMI = { width: 320, height: 162, cx: 160, cy: 150, r: 118 };
/** The ring's box and arc, in its SVG's units. */
export const RING = { size: 140, cx: 70, cy: 70, r: 54 };

const RING_START_DEG = 135;
const RING_SWEEP_DEG = 270;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** Drops floating-point noise (6.8999999999999995 is 6.9) at any size of number. */
const tidy = (n: number) => Number(n.toPrecision(12));

/** A value's place on the scale, from 0 to 1. A value past an end stays at that end. */
export function fraction(value: number, scale: Scale): number {
  // A scale with no room has no places to tell apart: everything sits at its start.
  if (!(scale.max > scale.min)) return 0;
  return clamp01((value - scale.min) / (scale.max - scale.min));
}

/**
 * A scale for a band that came with none: the band with half its width added on each
 * side. A band that does not go below zero keeps a scale that does not either.
 */
export function autoScale(band: Band): Scale {
  const width = band.max - band.min;
  const pad = width > 0 ? width / 2 : Math.max(Math.abs(band.min) / 2, 1);
  const min = band.min >= 0 ? Math.max(0, band.min - pad) : band.min - pad;
  return { min: tidy(min), max: tidy(band.max + pad) };
}

/** A point as SVG path text, one decimal: "141.5,33.5". */
export function xy(point: [number, number]): string {
  return `${point[0].toFixed(1)},${point[1].toFixed(1)}`;
}

/** The point at `t` on the semicircle, or on a circle of radius `r` about its center. */
export function semiPoint(t: number, r = SEMI.r): [number, number] {
  const a = Math.PI * (1 - t);
  return [SEMI.cx + r * Math.cos(a), SEMI.cy - r * Math.sin(a)];
}

/** The semicircle's arc from `t0` to `t1`, as an SVG path. */
export function semiArc(t0: number, t1: number): string {
  return `M${xy(semiPoint(t0))}A${SEMI.r},${SEMI.r} 0 0 1 ${xy(semiPoint(t1))}`;
}

/** The point at `t` on the ring, or on a circle of radius `r` about its center. */
export function ringPoint(t: number, r = RING.r): [number, number] {
  const a = ((RING_START_DEG + RING_SWEEP_DEG * t) * Math.PI) / 180;
  return [RING.cx + r * Math.cos(a), RING.cy + r * Math.sin(a)];
}

/** The ring's arc from `t0` to `t1`, as an SVG path. */
export function ringArc(t0: number, t1: number): string {
  const large = (t1 - t0) * RING_SWEEP_DEG > 180 ? 1 : 0;
  return `M${xy(ringPoint(t0))}A${RING.r},${RING.r} 0 ${large} 1 ${xy(ringPoint(t1))}`;
}
