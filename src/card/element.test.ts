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
async function mounted(raw: Record<string, unknown>): Promise<Card> {
  await import("./element");
  const card = document.createElement("instrument-gauge-card") as Card;
  card.setConfig(raw);
  card.hass = { states: STATES };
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
