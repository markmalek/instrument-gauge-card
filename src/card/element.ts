// The gauge card's custom element: a sensor on a dial, a ring or a comparison bar.
//
// The card has no dependencies. It builds its HTML as text (render.ts) and, whenever
// one of its entities changes, makes the nodes in its shadow root match that text
// (morph.ts): a part that did not change stays the node it was. It loads nothing from
// the network: fonts come from the theme, with system fonts behind them.

import { morphInto } from "../shared/morph";
import { readThemeColors, SchemeWatch } from "../shared/scheme";
import { type GaugeConfig, type Gesture, isWide, parseConfig, type RawConfig, TAG } from "./config";
import { configForm } from "./editor";
import { readingOf } from "./format";
import { type Frames, frameFailed, frameLoaded, wantFrame } from "./frames";
import { Gestures } from "./gestures";
import { buildModel, type HaState, RATIO, WIDE_RATIO } from "./model";
import { renderCard } from "./render";
import { STYLES } from "./styles";

export { TAG };

/** Set by the bundler to the release's version; absent when the source runs unbundled. */
declare const __CARD_VERSION__: string | undefined;

/**
 * The attributes that say which part a node is: its class, and the entity a tap on it
 * opens. A node is kept across a redraw only for the same part, so a press that began
 * on one reading never ends on another.
 */
const PARTS = ["class", "data-entity"];

/** The part of Home Assistant's `hass` object this card reads. */
interface Hass {
  states: Record<string, HaState>;
  themes?: { darkMode?: boolean; theme?: string };
  locale?: { language?: string };
  language?: string;
}

/** The attributes of an entity's state that change what the card draws. */
const DRAWN_ATTRIBUTES = ["min", "max", "unit_of_measurement", "friendly_name"];
const RINGS_PER_ROW = 4;
/** How many failed picture addresses the card remembers beyond those its config names. */
const MAX_FAILED = 20;
/** A card's width in a sections view, half a section and a whole one, in pixels. */
const HALF_WIDTH = 288;
const FULL_WIDTH = 592;
/** A masonry view counts height in rows of about this many pixels. */
const ROW_HEIGHT = 50;

class InstrumentGaugeCard extends HTMLElement {
  #config?: GaugeConfig;
  #hass?: Hass;
  #mount?: HTMLDivElement;
  /** A hidden element the theme's colors are read from. */
  #probe?: HTMLSpanElement;
  /** What the last drawing was made from; the card draws again only when it changes. */
  #drawn = "";
  /** Keeps dark or light current from the theme's own colors (scheme.ts). */
  readonly #watch = new SchemeWatch(
    () => (this.#probe && this.isConnected ? readThemeColors(this.#probe) : null),
    (fn) => requestAnimationFrame(fn),
    () => this.#paintTheme(),
  );
  /** The card color now set on the host; "" for none. */
  #card = "";
  /** The pictures now held: one in front, perhaps one loading behind it. */
  #frames?: Frames;
  /** Picture addresses that failed to load, oldest first. They are not tried again. */
  readonly #failed = new Set<string>();
  /** Tells a tap from a hold and a double tap. */
  readonly #gestures = new Gestures(
    () => ({
      hold: this.#config?.actions.hold.action !== "none",
      double: this.#config?.actions.double_tap.action !== "none",
    }),
    (gesture, target) => this.#act(gesture, target),
  );

  setConfig(raw: RawConfig) {
    this.#config = parseConfig(raw);
    // A card forced to dark or light keeps its built-in colors instead of the theme's.
    this.toggleAttribute("data-forced", this.#config.colorScheme !== "auto");
    // A new config starts over: an address that failed may have been fixed, and a press
    // begun under the old config is not acted on under this one.
    this.#gestures.stop();
    this.#frames = undefined;
    this.#failed.clear();
    this.#drawn = "";
    this.#render();
  }

  set hass(hass: Hass) {
    this.#hass = hass;
    this.#render();
  }

  connectedCallback() {
    if (!this.shadowRoot) {
      const shadow = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = STYLES;
      // Home Assistant's own card frame. On a page without it, the stylesheet draws one.
      const frame = document.createElement("ha-card");
      this.#mount = document.createElement("div");
      this.#mount.className = "gc-mount";
      this.#listen(this.#mount);
      // A picture's load and error do not bubble: they are caught on their way down.
      this.#mount.addEventListener("load", (event) => this.#pictured(event, true), true);
      this.#mount.addEventListener("error", (event) => this.#pictured(event, false), true);
      frame.append(this.#mount);
      this.#probe = document.createElement("span");
      this.#probe.hidden = true;
      shadow.append(style, frame, this.#probe);
    }
    this.#drawn = "";
    // A card can come back under another view's theme: read the colors again.
    this.#watch.reset();
    this.#render();
  }

  disconnectedCallback() {
    this.#gestures.stop();
  }

  /** Presses on the card: the mouse, a finger and the keyboard. */
  #listen(mount: HTMLElement) {
    const gestures = this.#gestures;
    mount.addEventListener("pointerdown", (event) => {
      if (event.button === 0) gestures.down(event.clientX, event.clientY, event.target);
    });
    mount.addEventListener("pointermove", (event) => gestures.move(event.clientX, event.clientY));
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
      mount.addEventListener(type, () => gestures.up());
    }
    // A double tap is two clicks on one thing a tap or a double tap acts on: a reading
    // or a row when either opens one, else the card. Parts named for a hold alone do
    // not split the card.
    mount.addEventListener("click", (event) => {
      const target = event.target as Element | null;
      const actions = this.#config?.actions;
      const byPart = [actions?.tap, actions?.double_tap].some((a) => a?.action === "more-info");
      const part = byPart ? target?.closest?.("[data-entity]") : null;
      gestures.click(target, part ?? mount);
    });
    // A long press on a touch screen opens the browser's menu, which a hold replaces.
    mount.addEventListener("contextmenu", (event) => {
      if (this.#config?.actions.hold.action !== "none") event.preventDefault();
    });
    mount.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      // Space would scroll the page; the key is a press on the card instead.
      if (this.#act("tap", event.target)) event.preventDefault();
    });
  }

  /** The card's height for a masonry view, in rows of about 50 pixels. */
  getCardSize() {
    const config = this.#config;
    if (!config) return 4;
    // A row placed in the footer adds no line of its own.
    const rowLines = Math.ceil(config.rows.filter((r) => r.place !== "footer").length / 2);
    const lines = rowLines + this.#pictureRows(config);
    if (config.mode === "semicircle") return 6 + lines;
    if (config.mode === "compare") return 5 + lines;
    if (config.mode === "bar") return 4 + lines;
    return 2 + 3 * Math.ceil(config.entities.length / RINGS_PER_ROW) + lines;
  }

  /** The rows of a masonry view a card's picture takes, at the width a card usually has. */
  #pictureRows(config: GaugeConfig): number {
    if (!config.picture) return 0;
    const wide = isWide(config);
    const ratio = config.picture.aspectRatio ?? (wide ? WIDE_RATIO : RATIO);
    return Math.ceil((wide ? FULL_WIDTH : HALF_WIDTH) / ratio / ROW_HEIGHT);
  }

  /**
   * The card's place in a sections view: half a section, or all of it for a comparison
   * or a group of rings. Half a section is also the least it can be: a section may be
   * 320 pixels wide, and a quarter of that has no room for a dial. The height follows
   * the content, which the card's options change too much for one number of rows to fit.
   */
  getGridOptions() {
    const config = this.#config;
    const wide = config ? isWide(config) : false;
    return { columns: wide ? 12 : 6, rows: "auto", min_columns: 6 };
  }

  static getStubConfig(hass: Hass): RawConfig {
    const id = Object.keys(hass.states).find(
      (k) =>
        k.startsWith("sensor.") &&
        hass.states[k].attributes?.unit_of_measurement &&
        readingOf(hass.states[k].state) !== null,
    );
    return { entity: id ?? "sensor.temperature" };
  }

  /** The card's visual editor: a form Home Assistant draws (editor.ts). */
  static getConfigForm() {
    return configForm();
  }

  /**
   * A tap, a hold or a double tap on the card, or Enter or Space for a tap. more-info
   * asks Home Assistant to open the dialog of the reading or row pressed; navigate hands
   * the path to Home Assistant, which moves to it as its own cards do, without loading
   * the page again. True when the press did something.
   */
  #act(gesture: Gesture, target: EventTarget | null): boolean {
    const action = this.#config?.actions[gesture];
    if (!action || action.action === "none") return false;
    if (action.action === "more-info") {
      // What was pressed is an element inside the card: a shape, a word or the part itself.
      const pressed = target as Element | null;
      const entityId = pressed?.closest?.<HTMLElement>("[data-entity]")?.dataset.entity;
      if (!entityId) return false;
      this.#fire("hass-more-info", { entityId });
      return true;
    }
    const navigate = {
      action: "navigate",
      navigation_path: action.path,
      navigation_replace: action.replace,
    };
    this.#fire("hass-action", { config: { [`${gesture}_action`]: navigate }, action: gesture });
    return true;
  }

  #fire(type: string, detail: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  /**
   * A picture loaded, or failed to. One that loaded behind the front one may come to
   * the front; one that failed is not tried again, and the card draws without it.
   */
  #pictured(event: Event, loaded: boolean) {
    const img = event.target as Element | null;
    const src = img?.classList?.contains("gc-img") ? img.getAttribute("src") : null;
    if (!src || !this.#frames) return;
    if (loaded) {
      // A picture the browser already had loads at once, before its clear starting
      // look was ever drawn, and would then appear with no fade. Reading its style
      // makes the browser take that look in first.
      if (img) void getComputedStyle(img).opacity;
      this.#frames = frameLoaded(this.#frames, src);
    } else {
      this.#forget(src);
      this.#frames = frameFailed(this.#frames, src);
    }
    this.#render();
  }

  /**
   * Remember an address that failed. An address the config names is kept for as long
   * as the config: forgetting one would make it the wanted picture again, and a card
   * whose pictures all fail would try them in turn forever. Only an entity's own
   * addresses, which change over time, are forgotten, the oldest first.
   */
  #forget(src: string) {
    this.#failed.add(src);
    if (this.#failed.size <= MAX_FAILED) return;
    const picture = this.#config?.picture;
    const named = new Set([picture?.image, ...(picture?.rules ?? []).map((rule) => rule.image)]);
    const passing = [...this.#failed].find((address) => !named.has(address));
    if (passing !== undefined) this.#failed.delete(passing);
  }

  /**
   * Dark or light, and the solid color of the theme's cards, set on the host for the
   * CSS. A forced card is what its config says and keeps its built-in card color.
   *
   * ha-card paints the frame from --ha-card-background, which a theme may set apart
   * from --card-background-color, or make see-through. The marks cut out of the dial
   * need the solid color that is really behind them, so the one that was read is set
   * as --gauge-card here, over the stylesheet's own.
   */
  #paintTheme() {
    if (!this.isConnected) return;
    const pick = this.#config?.colorScheme ?? "auto";
    const mode = pick === "auto" ? this.#watch.current(this.#hass?.themes) : pick;
    if (this.dataset.mode !== mode) this.dataset.mode = mode;
    // A glass theme's card is see-through; the stylesheet then thins the panels too.
    this.toggleAttribute("data-glass", pick === "auto" && this.#watch.glass);
    const card = pick === "auto" ? (this.#watch.background ?? "") : "";
    if (card === this.#card) return;
    this.#card = card;
    if (card) this.style.setProperty("--gauge-card", card);
    else this.style.removeProperty("--gauge-card");
  }

  /** Every state change in the house sets `hass`; this is what matters to this card. */
  #key(config: GaugeConfig, hass: Hass, locale: string | undefined): string {
    const part = (id: string, attributes: string[]) => {
      const s = hass.states[id];
      return s ? [s.state, ...attributes.map((a) => s.attributes?.[a])] : null;
    };
    const picture = config.picture;
    return JSON.stringify([
      locale,
      config.entities.map((e) => part(e.entity, DRAWN_ATTRIBUTES)),
      config.rows.map((r) =>
        part(r.entity, [...DRAWN_ATTRIBUTES, ...(r.attribute ? [r.attribute] : [])]),
      ),
      // What chooses the picture, and the pictures now held.
      picture?.entity ? part(picture.entity, ["entity_picture"]) : null,
      picture?.rules.map((rule) => (rule.entity ? part(rule.entity, []) : null)),
      [...this.#failed],
      this.#frames,
    ]);
  }

  #render() {
    const config = this.#config;
    const hass = this.#hass;
    const mount = this.#mount;
    if (!this.isConnected || !config || !hass || !mount) return;
    this.#paintTheme();
    const locale = hass.locale?.language ?? hass.language;
    if (this.#key(config, hass, locale) === this.#drawn) return;
    const model = buildModel(config, hass.states, locale, this.#failed);
    this.#frames = model.picture ? wantFrame(this.#frames, model.picture.src) : undefined;
    // The key is taken after the frames are settled: they are part of what was drawn.
    this.#drawn = this.#key(config, hass, locale);
    // renderCard escapes every string that came from the config or from Home Assistant.
    morphInto(mount, renderCard(model, config.labels, config.columns, this.#frames), PARTS);
  }
}

if (!customElements.get(TAG)) {
  customElements.define(TAG, InstrumentGaugeCard);
  const w = window as Window & { customCards?: Record<string, unknown>[] };
  w.customCards ??= [];
  w.customCards.push({
    type: TAG,
    name: "Instrument Gauge",
    description: "A sensor on a dial, a ring or a comparison bar.",
    preview: true,
    documentationURL: "https://github.com/markmalek/instrument-gauge-card",
  });
  const version = typeof __CARD_VERSION__ === "string" ? __CARD_VERSION__ : "dev";
  console.info(`${TAG} ${version}`);
}
