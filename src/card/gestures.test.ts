// Telling a tap from a hold and a double tap, on a clock the test runs by hand.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Gesture } from "./config";
import { DOUBLE_MS, Gestures, HOLD_MS, type Wanted } from "./gestures";

/** A clock that runs only when told to, and the gestures it produced. */
function rig(wanted: Wanted, acts: (gesture: Gesture) => boolean = () => true) {
  let now = 0;
  let next = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const seen: [Gesture, unknown][] = [];
  const gestures = new Gestures(
    () => wanted,
    (gesture, target) => {
      seen.push([gesture, target]);
      return acts(gesture);
    },
    {
      set: (fn, ms) => {
        timers.set(++next, { at: now + ms, fn });
        return next;
      },
      clear: (id) => timers.delete(id as number),
    },
  );
  const run = (ms: number) => {
    now += ms;
    for (const [id, timer] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
      if (timer.at > now) continue;
      timers.delete(id);
      timer.fn();
    }
  };
  return { gestures, seen, run, pending: () => timers.size };
}

const A = { name: "a" } as unknown as EventTarget;
const B = { name: "b" } as unknown as EventTarget;

test("with no hold or double tap, a click is a tap at once", () => {
  const { gestures, seen, pending } = rig({ hold: false, double: false });
  gestures.down(0, 0, A);
  assert.equal(pending(), 0, "no hold is timed");
  gestures.up();
  gestures.click(A);
  gestures.click(B);
  assert.deepEqual(seen, [
    ["tap", A],
    ["tap", B],
  ]);
});

test("a press held long enough is a hold, and the click that ends it is no tap", () => {
  const { gestures, seen, run } = rig({ hold: true, double: false });
  gestures.down(10, 10, A);
  run(HOLD_MS - 1);
  assert.deepEqual(seen, []);
  run(1);
  assert.deepEqual(seen, [["hold", A]]);
  gestures.up();
  gestures.click(A);
  assert.deepEqual(seen, [["hold", A]]);
  // The next press starts afresh.
  gestures.down(10, 10, B);
  gestures.up();
  gestures.click(B);
  assert.deepEqual(seen, [
    ["hold", A],
    ["tap", B],
  ]);
});

test("a press let go early is a tap, and one that moves is neither", () => {
  const { gestures, seen, run } = rig({ hold: true, double: false });
  gestures.down(0, 0, A);
  run(HOLD_MS - 100);
  gestures.up();
  run(HOLD_MS);
  gestures.click(A);
  assert.deepEqual(seen, [["tap", A]]);

  // A small wobble is still a hold; a scroll is not.
  gestures.down(0, 0, A);
  gestures.move(3, 4);
  run(HOLD_MS);
  assert.deepEqual(seen.at(-1), ["hold", A]);
  gestures.down(0, 0, B);
  gestures.move(30, 0);
  run(HOLD_MS);
  assert.equal(seen.length, 2, "no second hold");
  // A move with no press under way does nothing.
  gestures.move(100, 100);
});

test("with a double tap wanted, a tap waits for a second one on the same part", () => {
  const { gestures, seen, run } = rig({ hold: false, double: true });
  // Two nodes inside one part: the key names the part.
  gestures.click(A, "part");
  run(DOUBLE_MS - 1);
  assert.deepEqual(seen, []);
  gestures.click(B, "part");
  assert.deepEqual(seen, [["double_tap", B]]);
  run(DOUBLE_MS);
  assert.equal(seen.length, 1, "the first tap was taken into the double tap");

  gestures.click(A);
  run(DOUBLE_MS);
  assert.deepEqual(seen.at(-1), ["tap", A]);
});

test("taps on two different parts are two taps, not a double tap", () => {
  const { gestures, seen, run } = rig({ hold: false, double: true });
  gestures.click(A, "first reading");
  gestures.click(B, "second reading");
  // The first part's tap is not kept waiting behind the second's.
  assert.deepEqual(seen, [["tap", A]]);
  run(DOUBLE_MS);
  assert.deepEqual(seen, [
    ["tap", A],
    ["tap", B],
  ]);
});

test("a double tap that does nothing is the tap its first click would have been", () => {
  const { gestures, seen, run } = rig({ hold: false, double: true }, (g) => g !== "double_tap");
  gestures.click(A, "card");
  gestures.click(B, "card");
  run(DOUBLE_MS);
  assert.deepEqual(seen, [
    ["double_tap", B],
    ["tap", A],
  ]);
});

test("a hold that does nothing leaves the press to be a tap", () => {
  const { gestures, seen, run } = rig({ hold: true, double: false }, (g) => g !== "hold");
  gestures.down(0, 0, A);
  run(HOLD_MS);
  gestures.up();
  gestures.click(A);
  assert.deepEqual(seen, [
    ["hold", A],
    ["tap", A],
  ]);
});

test("stop forgets a press under way", () => {
  const { gestures, seen, run, pending } = rig({ hold: true, double: true });
  gestures.down(0, 0, A);
  gestures.click(A);
  gestures.stop();
  assert.equal(pending(), 0);
  run(HOLD_MS * 2);
  assert.deepEqual(seen, []);
  gestures.stop();
});
