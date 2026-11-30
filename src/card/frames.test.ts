import assert from "node:assert/strict";
import { test } from "node:test";
import { frameFailed, frameLoaded, wantFrame } from "./frames";

const one = wantFrame(undefined, "/day.webp");
const loading = wantFrame(one, "/night.webp");
const loaded = frameLoaded(loading, "/night.webp");
const night = wantFrame(loaded, "/night.webp");

test("the first picture goes straight to the front", () => {
  assert.deepEqual(one, { a: "/day.webp", front: "a", ready: false });
  assert.equal(wantFrame(one, "/day.webp"), one);
});

test("a new picture waits behind the one that shows until it has loaded", () => {
  assert.deepEqual(loading, { a: "/day.webp", b: "/night.webp", front: "a", ready: false });
  // Asked for again while it loads: nothing changes.
  assert.equal(wantFrame(loading, "/night.webp"), loading);
  assert.deepEqual(loaded, { a: "/day.webp", b: "/night.webp", front: "a", ready: true });
  assert.deepEqual(night, { a: "/day.webp", b: "/night.webp", front: "b", ready: true });
});

test("a picture that is no longer wanted does not come to the front when it loads", () => {
  // Day, then night, then day again before night had loaded.
  const back = wantFrame(loading, "/day.webp");
  assert.equal(back.front, "a");
  assert.equal(wantFrame(frameLoaded(back, "/night.webp"), "/day.webp").front, "a");
});

test("a picture that comes back is shown at once: it has already loaded", () => {
  assert.deepEqual(wantFrame(night, "/day.webp"), {
    a: "/day.webp",
    b: "/night.webp",
    front: "a",
    ready: true,
  });
});

test("a third picture takes the slot behind", () => {
  assert.deepEqual(wantFrame(night, "/dry.webp"), {
    a: "/dry.webp",
    b: "/night.webp",
    front: "b",
    ready: false,
  });
});

test("a load of some other picture changes nothing", () => {
  assert.equal(frameLoaded(night, "/other.webp"), night);
  assert.equal(frameLoaded(one, "/day.webp"), one);
});

test("a picture that failed is let go", () => {
  // The one behind: the front one stays.
  assert.deepEqual(frameFailed(loading, "/night.webp"), {
    a: "/day.webp",
    front: "a",
    ready: false,
  });
  // The front one, with a loaded picture behind it: that one shows.
  assert.deepEqual(frameFailed(night, "/night.webp"), { a: "/day.webp", front: "a", ready: false });
  // The front one, with nothing loaded behind it: nothing is held.
  assert.equal(frameFailed(one, "/day.webp"), undefined);
  assert.equal(frameFailed(loading, "/day.webp"), undefined);
  assert.equal(frameFailed(night, "/other.webp"), night);
});
