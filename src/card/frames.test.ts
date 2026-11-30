import assert from "node:assert/strict";
import { test } from "node:test";
import { type Frames, frameFailed, frameLoaded, wantFrame } from "./frames";

const none = { a: false, b: false };
const one = wantFrame(undefined, "/day.webp");
const shown = frameLoaded(one, "/day.webp");
const loading = wantFrame(shown, "/night.webp");
const loaded = frameLoaded(loading, "/night.webp");
const night = wantFrame(loaded, "/night.webp");

test("the first picture goes straight to the front, loaded or not", () => {
  assert.deepEqual(one, { a: "/day.webp", front: "a", ready: none });
  assert.equal(wantFrame(one, "/day.webp"), one);
  assert.deepEqual(shown, { a: "/day.webp", front: "a", ready: { a: true, b: false } });
});

test("a new picture waits behind the one that shows until it has loaded", () => {
  assert.deepEqual(loading, {
    a: "/day.webp",
    b: "/night.webp",
    front: "a",
    ready: { a: true, b: false },
  });
  // Asked for again while it loads: nothing changes.
  assert.equal(wantFrame(loading, "/night.webp"), loading);
  assert.deepEqual(loaded.ready, { a: true, b: true });
  assert.equal(loaded.front, "a");
  assert.deepEqual(night, {
    a: "/day.webp",
    b: "/night.webp",
    front: "b",
    ready: { a: true, b: true },
  });
});

test("a picture that is no longer wanted does not come to the front when it loads", () => {
  // Day, then night, then day again before night had loaded.
  const back = wantFrame(loading, "/day.webp");
  assert.equal(back.front, "a");
  assert.equal(wantFrame(frameLoaded(back, "/night.webp"), "/day.webp").front, "a");
});

test("a picture that comes back is shown at once when it has already loaded", () => {
  assert.deepEqual(wantFrame(night, "/day.webp"), {
    a: "/day.webp",
    b: "/night.webp",
    front: "a",
    ready: { a: true, b: true },
  });
});

test("a first picture still loading does not come back over the one that loaded", () => {
  // The first picture is slow. A second is wanted, loads and takes the front. The
  // first is then wanted again while it is still loading: the loaded one must stay.
  const slow = wantFrame(one, "/night.webp");
  const replaced = wantFrame(frameLoaded(slow, "/night.webp"), "/night.webp");
  assert.equal(replaced.front, "b");
  assert.deepEqual(replaced.ready, { a: false, b: true });
  const waiting = wantFrame(replaced, "/day.webp");
  assert.equal(waiting.front, "b", "the loaded picture stays in front");
  assert.equal(waiting, replaced);
  // Once the first has loaded it comes forward.
  const arrived = frameLoaded(waiting, "/day.webp");
  assert.deepEqual(arrived.ready, { a: true, b: true });
  assert.equal(wantFrame(arrived, "/day.webp").front, "a");
});

test("a third picture takes the slot behind, as one that has not loaded", () => {
  assert.deepEqual(wantFrame(night, "/dry.webp"), {
    a: "/dry.webp",
    b: "/night.webp",
    front: "b",
    ready: { a: false, b: true },
  });
});

test("a load of some other picture changes nothing", () => {
  assert.equal(frameLoaded(night, "/other.webp"), night);
  assert.equal(frameLoaded(shown, "/day.webp"), shown);
});

test("a picture that failed is let go", () => {
  // The one behind: the front one stays, loaded as it was.
  assert.deepEqual(frameFailed(loading, "/night.webp"), {
    a: "/day.webp",
    front: "a",
    ready: { a: true, b: false },
  });
  // The front one, with a loaded picture behind it: that one shows.
  assert.deepEqual(frameFailed(night, "/night.webp"), {
    a: "/day.webp",
    front: "a",
    ready: { a: true, b: false },
  });
  // The front one, with nothing loaded behind it: nothing is held.
  assert.equal(frameFailed(one, "/day.webp"), undefined);
  assert.equal(frameFailed(loading, "/day.webp"), undefined);
  assert.equal(frameFailed(night, "/other.webp"), night);
});

test("the front picture failing does not bring forward one that never loaded", () => {
  // Night is in front and loaded; day, behind it, never loaded. Night fails (its file
  // was removed): day has nothing to show yet, so nothing is held.
  const slow = wantFrame(one, "/night.webp");
  const replaced: Frames = wantFrame(frameLoaded(slow, "/night.webp"), "/night.webp");
  assert.equal(frameFailed(replaced, "/night.webp"), undefined);
});
