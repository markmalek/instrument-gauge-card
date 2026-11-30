// The gauge card's custom element: a sensor on a dial, a ring or a comparison bar.
//
// The card has no dependencies. It builds its HTML as text (render.ts) and, whenever
// one of its entities changes, makes the nodes in its shadow root match that text
// (morph.ts): a part that did not change stays the node it was. It loads nothing from
// the network: fonts come from the theme, with system fonts behind them.

import { morphInto } from "../shared/morph";
import { readThemeColors, SchemeWatch } from "../shared/scheme";
import { type GaugeConfig, isWide, parseConfig, type RawConfig, TAG } from "./config";
import { configForm } from "./editor";
import { readingOf } from "./format";
import { buildModel, type HaState } from "./model";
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

  setConfig(raw: RawConfig) {
    this.#config = parseConfig(raw);
    // A card forced to dark or light keeps its built-in colors instead of the theme's.
    this.toggleAttribute("data-forced", this.#config.colorScheme !== "auto");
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
      this.#mount.addEventListener("click", (event) => this.#open(event));
      this.#mount.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        // Space would scroll the page; the key is a press on the reading instead.
        if (this.#open(event)) event.preventDefault();
      });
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

  /** The card's height for a masonry view, in rows of about 50 pixels. */
  getCardSize() {
    const config = this.#config;
    if (!config) return 4;
    // A row placed in the footer adds no line of its own.
    const rowLines = Math.ceil(config.rows.filter((r) => r.place !== "footer").length / 2);
    if (config.mode === "semicircle") return 6 + rowLines;
    if (config.mode === "compare") return 5 + rowLines;
    if (config.mode === "bar") return 4 + rowLines;
    return 2 + 3 * Math.ceil(config.entities.length / RINGS_PER_ROW) + rowLines;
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
   * A tap or a key press on a reading or a row: ask Home Assistant to open that
   * entity's dialog. True when the event landed on such a part.
   */
  #open(event: Event): boolean {
    // What was pressed is an element inside the card: a shape, a word or the part itself.
    const pressed = event.target as Element | null;
    const entityId = pressed?.closest<HTMLElement>("[data-entity]")?.dataset.entity;
    if (!entityId) return false;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }),
    );
    return true;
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
    return JSON.stringify([
      locale,
      config.entities.map((e) => part(e.entity, DRAWN_ATTRIBUTES)),
      config.rows.map((r) =>
        part(r.entity, [...DRAWN_ATTRIBUTES, ...(r.attribute ? [r.attribute] : [])]),
      ),
    ]);
  }

  #render() {
    const config = this.#config;
    const hass = this.#hass;
    const mount = this.#mount;
    if (!this.isConnected || !config || !hass || !mount) return;
    this.#paintTheme();
    const locale = hass.locale?.language ?? hass.language;
    const key = this.#key(config, hass, locale);
    if (key === this.#drawn) return;
    this.#drawn = key;
    // renderCard escapes every string that came from the config or from Home Assistant.
    morphInto(
      mount,
      renderCard(buildModel(config, hass.states, locale), config.labels, config.columns),
      PARTS,
    );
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
