// The card on a page: a reading that changes is changed where it is. The nodes that
// draw it stay, so nothing on the card is thrown away and built again for a new number.

import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";

// The element reads these as globals, as it does in a browser.
const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  customElements: dom.window.customElements,
  // The page's own event class: Node has one too, which a page's node will not carry.
  CustomEvent: dom.window.CustomEvent,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
});

interface State {
  state: string;
  attributes?: Record<string, unknown>;
}
type States = Record<string, State>;
type Card = HTMLElement & { setConfig(raw: unknown): void; hass: { states: States } };

const chlorine = (value: string): State => ({
  state: value,
  attributes: { unit_of_measurement: "ppm", friendly_name: "Free chlorine" },
});
const STATES: States = {
  "sensor.fc": chlorine("3.1"),
  "sensor.other_power": { state: "400" },
};
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test("a reading that changes is changed where it is, and its nodes stay", async () => {
  await import("./element");
  const card = document.createElement("instrument-gauge-card") as Card;
  card.setConfig({ entity: "sensor.fc", min: 0, max: 9 });
  card.hass = { states: STATES };
  document.body.append(card);
  const mount = card.shadowRoot?.querySelector("[class$='-mount']");
  assert.ok(mount, "the card has its mount");
  const nodes = [...mount.querySelectorAll("*")];
  assert.ok(nodes.length > 3, "the gauge is drawn");
  assert.match(mount.textContent ?? "", /3\.1/);

  const seen: MutationRecord[] = [];
  const observer = new dom.window.MutationObserver((records) => seen.push(...records));
  observer.observe(mount, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  card.hass = { states: { ...STATES, "sensor.fc": chlorine("3.4") } };
  await settle();
  seen.push(...observer.takeRecords());

  assert.match(mount.textContent ?? "", /3\.4/);
  const current = [...mount.querySelectorAll("*")];
  assert.equal(current.length, nodes.length);
  assert.ok(
    current.every((node, i) => node === nodes[i]),
    "every node is the one it was",
  );
  assert.ok(seen.length > 0, "the reading was changed");
  for (const change of seen) {
    assert.notEqual(change.type, "childList", "no node was taken out or put in for it");
  }

  // Another entity's change is nothing to this card.
  seen.length = 0;
  card.hass = {
    states: { ...STATES, "sensor.fc": chlorine("3.4"), "sensor.other_power": { state: "401" } },
  };
  await settle();
  seen.push(...observer.takeRecords());
  observer.disconnect();
  assert.equal(seen.length, 0);
  card.remove();
});

/** A card on the page with a config and one reading. */
async function mounted(raw: Record<string, unknown>, states: States = STATES): Promise<Card> {
  await import("./element");
  const card = document.createElement("instrument-gauge-card") as Card;
  card.setConfig(raw);
  card.hass = { states };
  document.body.append(card);
  return card;
}

/** The entities the card asked Home Assistant to open while `act` ran. */
function opened(card: Card, act: () => void): string[] {
  const ids: string[] = [];
  const listen = (event: Event) => ids.push((event as CustomEvent).detail.entityId);
  // On the page, not the card: the request has to leave the card's shadow root.
  document.body.addEventListener("hass-more-info", listen);
  act();
  document.body.removeEventListener("hass-more-info", listen);
  card.remove();
  return ids;
}

test("the card sits in Home Assistant's own frame", async () => {
  const card = await mounted({ entity: "sensor.fc" });
  const frame = card.shadowRoot?.querySelector("ha-card");
  assert.ok(frame, "the frame is an ha-card");
  assert.ok(frame.querySelector(".gc-mount > .gc"), "and the card is drawn inside it");
  card.remove();
});

test("a tap on a reading or a row asks for that entity's dialog", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    rows: [{ entity: "sensor.other_power", name: "Power" }],
  });
  const part = (selector: string) => card.shadowRoot?.querySelector<HTMLElement>(selector);
  const click = (selector: string) =>
    part(selector)?.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  const ids = opened(card, () => {
    // A tap lands on whatever is under the finger, inside the reading.
    click(".gc-ring svg");
    click(".gc-row-value");
    // The header opens nothing.
    click(".gc-head");
  });
  assert.deepEqual(ids, ["sensor.fc", "sensor.other_power"]);
});

test("Enter and Space on a reading open it, and other keys do not", async () => {
  const card = await mounted({ entity: "sensor.fc" });
  const ring = card.shadowRoot?.querySelector<HTMLElement>(".gc-ring");
  assert.equal(ring?.getAttribute("role"), "button");
  assert.equal(ring?.getAttribute("tabindex"), "0");
  const press = (key: string) => {
    const event = new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    ring?.dispatchEvent(event);
    return event.defaultPrevented;
  };
  let prevented: boolean[] = [];
  const ids = opened(card, () => {
    prevented = [press("Enter"), press(" "), press("a")];
  });
  assert.deepEqual(ids, ["sensor.fc", "sensor.fc"]);
  // Space must not also scroll the page.
  assert.deepEqual(prevented, [true, true, false]);
});

test("tap_action: none leaves nothing to tap", async () => {
  const card = await mounted({ entity: "sensor.fc", tap_action: { action: "none" } });
  assert.equal(card.shadowRoot?.querySelector("[data-entity]"), null);
  const ids = opened(card, () => {
    card.shadowRoot
      ?.querySelector(".gc-ring")
      ?.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  });
  assert.deepEqual(ids, []);
});

/** The requests the card sent to Home Assistant while `act` ran, in order. */
async function sent(act: () => void | Promise<void>): Promise<[string, unknown][]> {
  const seen: [string, unknown][] = [];
  const types = ["hass-more-info", "hass-action"];
  const listen = (event: Event) => seen.push([event.type, (event as CustomEvent).detail]);
  for (const type of types) document.body.addEventListener(type, listen);
  await act();
  for (const type of types) document.body.removeEventListener(type, listen);
  return seen;
}

const press = (node: Element | null | undefined, type: string, init: MouseEventInit = {}) => {
  const event = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  node?.dispatchEvent(event);
  return event;
};

const TO_PLANT = {
  action: "navigate",
  navigation_path: "/greenhouse/fern",
  navigation_replace: false,
};

test("a tap that navigates, anywhere on the card, asks Home Assistant to go there", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    rows: [{ entity: "sensor.other_power", name: "Power" }],
    tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" },
  });
  const root = card.shadowRoot?.querySelector(".gc");
  assert.equal(root?.getAttribute("role"), "button");
  assert.equal(root?.getAttribute("tabindex"), "0");
  const requests = await sent(() => {
    press(card.shadowRoot?.querySelector(".gc-ring svg"), "click");
    press(card.shadowRoot?.querySelector(".gc-head"), "click");
    press(card.shadowRoot?.querySelector(".gc-row-value"), "click");
  });
  const go = ["hass-action", { config: { tap_action: TO_PLANT }, action: "tap" }];
  assert.deepEqual(requests, [go, go, go]);
  card.remove();
});

test("Enter and Space on a card that navigates go there, and other keys do not", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" },
  });
  const root = card.shadowRoot?.querySelector(".gc");
  const key = (name: string) => {
    const event = new dom.window.KeyboardEvent("keydown", {
      key: name,
      bubbles: true,
      cancelable: true,
    });
    root?.dispatchEvent(event);
    return event.defaultPrevented;
  };
  let prevented: boolean[] = [];
  const requests = await sent(() => {
    prevented = [key("Enter"), key(" "), key("a")];
  });
  assert.equal(requests.length, 2);
  assert.deepEqual(prevented, [true, true, false]);
  card.remove();
});

test("a press held for half a second is a hold, and its release is not a tap", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" },
    hold_action: { action: "more-info" },
  });
  const ring = card.shadowRoot?.querySelector(".gc-ring svg");
  const menu = press(ring, "contextmenu");
  assert.equal(menu.defaultPrevented, true, "a long press opens no browser menu");
  const requests = await sent(async () => {
    press(ring, "pointerdown", { clientX: 5, clientY: 5 });
    await settle(550);
    press(ring, "pointerup");
    press(ring, "click");
    // A short press is still a tap.
    press(ring, "pointerdown", { clientX: 5, clientY: 5 });
    press(ring, "pointerup");
    press(ring, "click");
    // Another button than the main one starts no hold.
    press(ring, "pointerdown", { button: 2 });
    await settle(550);
  });
  assert.deepEqual(requests, [
    ["hass-more-info", { entityId: "sensor.fc" }],
    ["hass-action", { config: { tap_action: TO_PLANT }, action: "tap" }],
  ]);
  card.remove();
});

test("with no hold, a long press is left to the browser", async () => {
  const card = await mounted({ entity: "sensor.fc" });
  const ring = card.shadowRoot?.querySelector(".gc-ring svg");
  assert.equal(press(ring, "contextmenu").defaultPrevented, false);
  const requests = await sent(async () => {
    press(ring, "pointerdown");
    await settle(550);
  });
  assert.deepEqual(requests, []);
  card.remove();
});

test("a double tap does its own action, and a single tap waits to be sure", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    double_tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" },
  });
  const ring = card.shadowRoot?.querySelector(".gc-ring svg");
  const requests = await sent(async () => {
    press(ring, "click");
    press(ring, "click");
    await settle(300);
    press(ring, "click");
    await settle(300);
  });
  assert.deepEqual(requests, [
    ["hass-action", { config: { double_tap_action: TO_PLANT }, action: "double_tap" }],
    ["hass-more-info", { entityId: "sensor.fc" }],
  ]);
  card.remove();
});

test("taps on two readings, with a double tap set, open both", async () => {
  const card = await mounted({
    entities: ["sensor.fc", "sensor.other_power"],
    double_tap_action: { action: "more-info" },
  });
  const [first, second] = card.shadowRoot?.querySelectorAll(".gc-ring svg") ?? [];
  const requests = await sent(async () => {
    press(first, "click");
    press(second, "click");
    await settle(300);
  });
  assert.deepEqual(requests, [
    ["hass-more-info", { entityId: "sensor.fc" }],
    ["hass-more-info", { entityId: "sensor.other_power" }],
  ]);
  card.remove();
});

test("a hold that opens a reading does not split the card's double tap", async () => {
  const go = (path: string) => ({ action: "navigate", navigation_path: path });
  const card = await mounted({
    entity: "sensor.fc",
    tap_action: go("/tap"),
    double_tap_action: go("/double"),
    hold_action: { action: "more-info" },
  });
  const requests = await sent(async () => {
    // Both clicks are on the card, which is what tap and double tap act on.
    press(card.shadowRoot?.querySelector(".gc-head"), "click");
    press(card.shadowRoot?.querySelector(".gc-ring svg"), "click");
    await settle(300);
  });
  assert.deepEqual(requests, [
    [
      "hass-action",
      {
        config: { double_tap_action: { ...go("/double"), navigation_replace: false } },
        action: "double_tap",
      },
    ],
  ]);
  card.remove();
});

test("a double tap with nothing to open is the card's tap", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" },
    double_tap_action: { action: "more-info" },
  });
  const head = card.shadowRoot?.querySelector(".gc-head");
  const requests = await sent(async () => {
    press(head, "click");
    press(head, "click");
    await settle(300);
  });
  assert.deepEqual(requests, [
    ["hass-action", { config: { tap_action: TO_PLANT }, action: "tap" }],
  ]);
  card.remove();
});

test("a hold with nothing to open leaves the press a tap", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    tap_action: { action: "navigate", navigation_path: "/greenhouse/fern" },
    hold_action: { action: "more-info" },
  });
  // The header names no entity, so more-info has nothing to open there.
  const head = card.shadowRoot?.querySelector(".gc-head");
  const requests = await sent(async () => {
    press(head, "pointerdown");
    await settle(550);
    press(head, "pointerup");
    press(head, "click");
  });
  assert.deepEqual(requests, [
    ["hass-action", { config: { tap_action: TO_PLANT }, action: "tap" }],
  ]);
  card.remove();
});

test("a press begun under one config is not acted on under the next", async () => {
  const old = { action: "navigate", navigation_path: "/old" };
  const card = await mounted({ entity: "sensor.fc", double_tap_action: old, hold_action: old });
  const ring = () => card.shadowRoot?.querySelector(".gc-ring svg");
  const requests = await sent(async () => {
    // A tap waiting for a second one, then a press on its way to a hold.
    press(ring(), "click");
    card.setConfig({
      entity: "sensor.fc",
      tap_action: { action: "navigate", navigation_path: "/new" },
    });
    await settle(300);
    card.setConfig({ entity: "sensor.fc", hold_action: old });
    press(ring(), "pointerdown");
    card.setConfig({
      entity: "sensor.fc",
      hold_action: { action: "navigate", navigation_path: "/new" },
    });
    await settle(550);
  });
  assert.deepEqual(requests, []);
  card.remove();
});

test("a tap still waiting when the card leaves the page is dropped", async () => {
  const card = await mounted({
    entity: "sensor.fc",
    double_tap_action: { action: "more-info" },
  });
  const requests = await sent(async () => {
    press(card.shadowRoot?.querySelector(".gc-ring svg"), "click");
    card.remove();
    await settle(300);
  });
  assert.deepEqual(requests, []);
});

interface Sized {
  getCardSize(): number;
  getGridOptions(): { columns: number; rows: string; min_columns: number };
}

test("the card tells each kind of view how much room it wants", async () => {
  await import("./element");
  const sized = (raw: Record<string, unknown>) => {
    const card = document.createElement("instrument-gauge-card") as Card & Sized;
    card.setConfig(raw);
    return card;
  };
  const one = sized({ entity: "sensor.fc" });
  const group = sized({ entities: ["sensor.a", "sensor.b", "sensor.c", "sensor.d", "sensor.e"] });
  const dial = sized({ mode: "semicircle", entity: "sensor.fc", rows: ["sensor.a", "sensor.b"] });
  const bar = sized({ mode: "compare", entities: ["sensor.a", "sensor.b"] });
  // Masonry: rows of about 50 pixels.
  assert.deepEqual(
    [one, group, dial, bar].map((card) => card.getCardSize()),
    [5, 8, 7, 5],
  );
  // Sections: half a section, or all of it for a group or a comparison, and never
  // less than half. Every width is a multiple of three columns.
  assert.deepEqual(one.getGridOptions(), { columns: 6, rows: "auto", min_columns: 6 });
  assert.deepEqual(group.getGridOptions(), { columns: 12, rows: "auto", min_columns: 6 });
  assert.deepEqual(bar.getGridOptions(), { columns: 12, rows: "auto", min_columns: 6 });
  // Before it has a config the card still answers.
  const bare = document.createElement("instrument-gauge-card") as Card & Sized;
  assert.equal(bare.getCardSize(), 4);
  assert.equal(bare.getGridOptions().columns, 6);
});

interface CardClass {
  getStubConfig(hass: { states: States }): Record<string, unknown>;
  getConfigForm(): { schema: unknown[] };
}

test("the card picker gets an entry, a first config and the editor form", async () => {
  await import("./element");
  const cards = (dom.window as unknown as { customCards: Record<string, unknown>[] }).customCards;
  const entry = cards.find((card) => card.type === "instrument-gauge-card");
  assert.ok(entry, "the card is in the picker");
  assert.equal(entry.name, "Instrument Gauge");
  assert.equal(entry.preview, true);
  assert.match(String(entry.documentationURL), /^https:\/\/github\.com\//);

  const cardClass = customElements.get("instrument-gauge-card") as unknown as CardClass;
  // The first config is the first sensor that has a unit and a number.
  const states: States = {
    "light.lamp": { state: "on" },
    "sensor.words": { state: "idle", attributes: { unit_of_measurement: "x" } },
    "sensor.bare": { state: "4" },
    "sensor.level": { state: "41", attributes: { unit_of_measurement: "%" } },
  };
  assert.deepEqual(cardClass.getStubConfig({ states }), { entity: "sensor.level" });
  // With none, a config that still draws: the card says the sensor is unavailable.
  const stub = cardClass.getStubConfig({ states: {} });
  assert.deepEqual(stub, { entity: "sensor.temperature" });
  assert.ok(cardClass.getConfigForm().schema.length > 0);
});

test("color_scheme forces the built-in colors, and auto follows the theme", async () => {
  const forced = await mounted({ entity: "sensor.fc", color_scheme: "light" });
  assert.equal(forced.hasAttribute("data-forced"), true);
  assert.equal(forced.dataset.mode, "light");
  forced.remove();
  const auto = await mounted({ entity: "sensor.fc" });
  assert.equal(auto.hasAttribute("data-forced"), false);
  auto.remove();
});

test("a row placed in the footer adds no height for a masonry view", async () => {
  await import("./element");
  const size = (raw: Record<string, unknown>) => {
    const card = document.createElement("instrument-gauge-card") as Card & Sized;
    card.setConfig(raw);
    return card.getCardSize();
  };
  assert.equal(
    size({ entity: "sensor.fc", rows: [{ entity: "sensor.a", place: "footer" }] }),
    size({ entity: "sensor.fc" }),
  );
});

test("a bar takes half a section and four rows of a masonry view", async () => {
  await import("./element");
  const card = document.createElement("instrument-gauge-card") as Card & Sized;
  card.setConfig({ mode: "bar", entity: "sensor.a" });
  assert.deepEqual(card.getGridOptions(), { columns: 6, rows: "auto", min_columns: 6 });
  assert.equal(card.getCardSize(), 4);
});

const inside = (card: Card) => card.shadowRoot?.querySelector("[class$='-mount']") as Element;
const BAR = { mode: "bar", entity: "sensor.fc", min: 0, max: 9 };
const SUN = {
  ...BAR,
  picture: {
    image: "/day.webp",
    rules: [{ image: "/night.webp", entity: "sun.sun", state: "below_horizon" }],
  },
};
const sun = (state: string): States => ({ ...STATES, "sun.sun": { state } });

test("a picture that fails to load gives way to the plain card, and a new address is tried", async () => {
  const card = await mounted({ ...BAR, picture: "/local/missing.jpg" });
  const img = inside(card).querySelector("img.gc-img");
  assert.ok(img, "the picture is drawn");
  img.dispatchEvent(new dom.window.Event("error"));
  await settle();
  assert.equal(inside(card).querySelector(".gc-picture"), null);
  assert.ok(inside(card).querySelector(".gc-head"), "the 1.0.0 header is back");
  card.setConfig({ ...BAR, picture: "/local/other.jpg" });
  assert.equal(inside(card).querySelector("img.gc-img")?.getAttribute("src"), "/local/other.jpg");
  card.remove();
});

test("a new picture loads behind the old one and comes to the front when it has loaded", async () => {
  const card = await mounted(SUN, sun("above_horizon"));
  const first = inside(card).querySelector("img.gc-img-a");
  assert.equal(first?.getAttribute("src"), "/day.webp");
  first?.dispatchEvent(new dom.window.Event("load"));
  await settle();
  card.hass = { states: sun("below_horizon") };
  const back = inside(card).querySelector("img.gc-img-b");
  assert.equal(back?.getAttribute("src"), "/night.webp");
  assert.equal(first?.getAttribute("data-front"), "true", "the old one still shows");
  assert.equal(back?.hasAttribute("data-front"), false);
  back?.dispatchEvent(new dom.window.Event("load"));
  await settle();
  assert.equal(inside(card).querySelector("img.gc-img-b"), back);
  assert.equal(back?.getAttribute("data-front"), "true");
  assert.equal(inside(card).querySelector("img.gc-img-a"), first, "the same node, now behind");
  assert.equal(first?.hasAttribute("data-front"), false);
  // Day again: that picture has loaded before, so it shows at once.
  card.hass = { states: sun("above_horizon") };
  assert.equal(first?.getAttribute("data-front"), "true");
  assert.equal(back?.hasAttribute("data-front"), false);
  card.remove();
});

test("a rule's picture that fails leaves the one that shows, and is not tried again", async () => {
  const card = await mounted(SUN, sun("above_horizon"));
  card.hass = { states: sun("below_horizon") };
  inside(card).querySelector("img.gc-img-b")?.dispatchEvent(new dom.window.Event("error"));
  await settle();
  assert.equal(inside(card).querySelector("img.gc-img-b"), null);
  assert.equal(inside(card).querySelector("img.gc-img-a")?.getAttribute("data-front"), "true");
  assert.equal(inside(card).querySelector("img.gc-img-a")?.getAttribute("src"), "/day.webp");
  card.remove();
});

test("the picture's node stays, untouched, when the reading changes", async () => {
  const card = await mounted({ ...BAR, picture: "/local/p.jpg" });
  const img = inside(card).querySelector("img.gc-img");
  assert.ok(img);
  const seen: MutationRecord[] = [];
  const observer = new dom.window.MutationObserver((records) => seen.push(...records));
  observer.observe(img, { attributes: true });
  card.hass = { states: { ...STATES, "sensor.fc": chlorine("3.4") } };
  await settle();
  seen.push(...observer.takeRecords());
  observer.disconnect();
  assert.match(inside(card).textContent ?? "", /3\.4/);
  assert.equal(inside(card).querySelector("img.gc-img"), img);
  assert.equal(seen.length, 0);
  card.remove();
});

test("a press on the picture opens the card's one entity", async () => {
  const card = await mounted({ ...BAR, picture: "/local/p.jpg" });
  const ids = opened(card, () => {
    inside(card)
      .querySelector("img.gc-img")
      ?.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  });
  assert.deepEqual(ids, ["sensor.fc"]);
});

test("a picture makes the card taller for a masonry view", async () => {
  await import("./element");
  const size = (raw: Record<string, unknown>) => {
    const card = document.createElement("instrument-gauge-card") as Card & Sized;
    card.setConfig(raw);
    return card.getCardSize();
  };
  assert.equal(size({ ...BAR }), 4);
  // 288 pixels wide at 4:3 is 216 tall: five rows of 50.
  assert.equal(size({ ...BAR, picture: "/p.jpg" }), 9);
  assert.equal(size({ ...BAR, picture: { image: "/p.jpg", aspect_ratio: "3:4" } }), 12);
  // A wide card: 592 pixels at 21:9 is 254 tall, six rows.
  assert.equal(
    size({ mode: "compare", entities: ["sensor.a", "sensor.b"], picture: "/p.jpg" }),
    5 + 6,
  );
});

test("pictures that all fail end at the plain card, however many a config names", async () => {
  // More addresses than the card would remember if it forgot the oldest: forgetting
  // one would make it the wanted picture again, and the card would never settle.
  const rules = Array.from({ length: 25 }, (_, i) => ({
    image: `/r${i}.png`,
    entity: "sensor.fc",
    state: "3.1",
  }));
  const card = await mounted({ ...BAR, picture: { image: "/default.png", rules } });
  let errors = 0;
  for (; errors < 60; errors++) {
    const img = inside(card).querySelector("img.gc-img[data-front]");
    if (!img) break;
    img.dispatchEvent(new dom.window.Event("error"));
    await settle();
  }
  assert.equal(errors, 26, "each address is tried once");
  assert.equal(inside(card).querySelector(".gc-picture"), null);
  assert.ok(inside(card).querySelector(".gc-head"));
  card.remove();
});

test("a slow first picture does not come back over the one that loaded in its place", async () => {
  // The day picture never finishes loading before night falls and the night picture
  // loads. Day is then wanted again: the loaded night picture stays until day arrives.
  const card = await mounted(SUN, sun("above_horizon"));
  const day = inside(card).querySelector("img.gc-img-a");
  card.hass = { states: sun("below_horizon") };
  const night = inside(card).querySelector("img.gc-img-b");
  night?.dispatchEvent(new dom.window.Event("load"));
  await settle();
  assert.equal(night?.getAttribute("data-front"), "true");
  card.hass = { states: sun("above_horizon") };
  await settle();
  assert.equal(night?.getAttribute("data-front"), "true", "the loaded picture stays in front");
  assert.equal(day?.hasAttribute("data-front"), false, "the pending one waits behind");
  assert.equal(inside(card).querySelector("img.gc-img-a"), day);
  day?.dispatchEvent(new dom.window.Event("load"));
  await settle();
  assert.equal(day?.getAttribute("data-front"), "true", "and comes forward once it has loaded");
  assert.equal(night?.hasAttribute("data-front"), false);
  card.remove();
});
