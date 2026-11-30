import assert from "node:assert/strict";
import { test } from "node:test";
import { autoScale, fraction, ringArc, ringPoint, semiArc, semiPoint, xy } from "./scale";

test("a value's place on the scale is clamped to its ends", () => {
  assert.equal(fraction(4.5, { min: 0, max: 9 }), 0.5);
  assert.equal(fraction(12, { min: 0, max: 9 }), 1);
  assert.equal(fraction(-3, { min: 0, max: 9 }), 0);
  assert.equal(fraction(-0.1, { min: -1, max: 1 }), 0.45);
});

test("a band with no scale is padded by half its width, not below zero", () => {
  assert.deepEqual(autoScale({ min: 7.2, max: 7.8 }), { min: 6.9, max: 8.1 });
  assert.deepEqual(autoScale({ min: 0, max: 0.3 }), { min: 0, max: 0.45 });
  assert.deepEqual(autoScale({ min: -0.3, max: 0.3 }), { min: -0.6, max: 0.6 });
  assert.deepEqual(autoScale({ min: 100, max: 100 }), { min: 50, max: 150 });
});

test("the semicircle runs from the left end over the top to the right end", () => {
  assert.equal(semiArc(0, 1), "M42.0,150.0A118,118 0 0 1 278.0,150.0");
  assert.equal(xy(semiPoint(0.45)), "141.5,33.5");
  assert.equal(xy(semiPoint(0.45, 96)), "145.0,55.2");
});

test("the ring sweeps 270 degrees and flags an arc over half a turn", () => {
  assert.equal(ringArc(0, 1), "M31.8,108.2A54,54 0 1 1 108.2,108.2");
  assert.equal(ringArc(2 / 9, 4 / 9), "M17.8,56.0A54,54 0 0 1 56.0,17.8");
  assert.equal(xy(ringPoint(5.95 / 9)), "107.2,30.8");
});

test("a very narrow band still gets a scale with room in it", () => {
  assert.deepEqual(autoScale({ min: 1e-7, max: 3e-7 }), { min: 0, max: 4e-7 });
  assert.deepEqual(autoScale({ min: 0, max: 0 }), { min: 0, max: 1 });
});

test("a scale with no room places every value at its start, never at NaN", () => {
  assert.equal(fraction(5, { min: 1, max: 1 }), 0);
  assert.equal(fraction(5, { min: 2, max: 1 }), 0);
});
