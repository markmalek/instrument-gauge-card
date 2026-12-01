// The card's colors and CSS, as text for its shadow root.
//
// Every color the card draws with is a --gauge-* variable. Each one reads, in order:
//
//   1. an --instrument-* variable: the Instrument theme sets them, and any theme (or
//      card-mod) may set one to point the card at a color of its own;
//   2. a standard Home Assistant theme variable where one fits;
//   3. else the built-in value below for the card's mode.
//
// Home Assistant decides dark or light, so the card switches its built-in values with
// a `data-mode` attribute on its host. A card with `color_scheme: dark | light` gets
// `data-forced` and keeps the built-in colors.
//
// Sizes, spacing, corners and fonts read Home Assistant's design tokens (--ha-space-*,
// --ha-font-size-*, --ha-border-radius-*, --ha-font-family-*), each with the token's
// own default behind it for a version of Home Assistant that does not have it. The
// numbers inside a drawing (stroke widths, the dot, a marker) are its geometry and
// stay as they are: they scale with the drawing, not with the page's type.

type Palette = Record<string, string>;

/** The built-in colors, used when no theme supplies one. */
export const BUILT_IN: { dark: Palette; light: Palette } = {
  dark: {
    card: "#10151f",
    inset: "#0c1119",
    track: "#161e2c",
    line: "#1c2431",
    hair: "#1a2230",
    sep: "#4a5568",
    strong: "#f1f5f9",
    text: "#e6ebf2",
    soft: "#a5b0c2",
    muted: "#8b96a8",
    faint: "#7d889b",
    hi: "#aeccff",
    ac: "#4c8dff",
    "ac-line": "#79aaff",
    ok: "#2dd4bf",
    "ok-text": "#6ee7b7",
    warn: "#f5b453",
    "warn-text": "#f5c27a",
    bad: "#f43f5e",
    "bad-text": "#fda4af",
    off: "#5d6a80",
    "series-2": "#22d3ee",
    "series-3": "#a78bfa",
    "series-4": "#fbbf24",
  },
  light: {
    card: "#ffffff",
    inset: "#f4f6fa",
    track: "#e3e8f0",
    line: "#d5dbe6",
    hair: "#e3e8f0",
    sep: "#a3adbd",
    strong: "#0b1220",
    text: "#1a2333",
    soft: "#45526a",
    muted: "#55617a",
    faint: "#5f6b82",
    hi: "#335eaa",
    ac: "#4c8dff",
    "ac-line": "#4c8dff",
    ok: "#0f766e",
    "ok-text": "#047857",
    warn: "#c2710c",
    "warn-text": "#92400e",
    bad: "#be123c",
    "bad-text": "#be123c",
    off: "#9aa4b5",
    "series-2": "#0e7490",
    "series-3": "#7c3aed",
    "series-4": "#b45309",
  },
};

const HA_TEXT = "--primary-text-color";
const HA_SOFT = "--secondary-text-color";
const HA_LINE = "--divider-color";
const HA_ACCENT = "--primary-color";

/** The theme variables each color reads before its built-in value. */
export const THEMED: Record<string, { instrument: string; ha: string }> = {
  card: { instrument: "card", ha: "--card-background-color" },
  inset: { instrument: "inset", ha: "--secondary-background-color" },
  track: { instrument: "track", ha: HA_LINE },
  line: { instrument: "line", ha: HA_LINE },
  hair: { instrument: "hair", ha: HA_LINE },
  sep: { instrument: "sep", ha: "--disabled-text-color" },
  strong: { instrument: "strong", ha: HA_TEXT },
  text: { instrument: "text", ha: HA_TEXT },
  soft: { instrument: "soft", ha: HA_SOFT },
  muted: { instrument: "muted", ha: HA_SOFT },
  faint: { instrument: "faint", ha: HA_SOFT },
  hi: { instrument: "hi", ha: HA_ACCENT },
  ac: { instrument: "ac", ha: HA_ACCENT },
  "ac-line": { instrument: "ac-line", ha: HA_ACCENT },
  ok: { instrument: "live", ha: "--success-color" },
  "ok-text": { instrument: "up", ha: "--success-color" },
  warn: { instrument: "warn", ha: "--warning-color" },
  "warn-text": { instrument: "warn-text", ha: "--warning-color" },
  bad: { instrument: "danger", ha: "--error-color" },
  "bad-text": { instrument: "down", ha: "--error-color" },
  off: { instrument: "off", ha: "--state-unavailable-color" },
  // Home Assistant's chart colors, leaving out its red: on this card red means bad.
  "series-2": { instrument: "cyan", ha: "--color-4" },
  "series-3": { instrument: "series-3", ha: "--color-5" },
  "series-4": { instrument: "series-4", ha: "--color-2" },
};

const builtIn = (palette: Palette) =>
  Object.entries(palette)
    .map(([key, value]) => `  --gauge-${key}: ${value};`)
    .join("\n");

const themed = (palette: Palette) =>
  Object.entries(palette)
    .map(([key, value]) => {
      const { instrument, ha } = THEMED[key];
      return `  --gauge-${key}: var(--instrument-${instrument}, var(${ha}, ${value}));`;
    })
    .join("\n");

/** Home Assistant's spacing token for `steps` of 4 pixels. */
const space = (steps: number) => `var(--ha-space-${steps}, ${steps * 4}px)`;

const FONT_SIZES = { xs: 10, s: 12, m: 14, l: 16, "3xl": 28, "4xl": 32 } as const;
/** Home Assistant's font size token. */
const size = (name: keyof typeof FONT_SIZES) =>
  `var(--ha-font-size-${name}, ${FONT_SIZES[name]}px)`;

const RADII = { sm: "4px", md: "8px", lg: "12px", pill: "9999px", circle: "50%" } as const;
/** Home Assistant's corner token. */
const radius = (name: keyof typeof RADII) => `var(--ha-border-radius-${name}, ${RADII[name]})`;

/** The width of a hairline: a border or a divider. */
const HAIRLINE = "var(--ha-border-width-sm, 1px)";

const TOKENS = `
:host {
${builtIn(BUILT_IN.dark)}
  --gauge-mono: var(--ha-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  --gauge-sans: var(--ha-font-family-body, system-ui, -apple-system, "Segoe UI", sans-serif);
}
:host([data-mode="light"]) {
${builtIn(BUILT_IN.light)}
}
:host(:not([data-forced])) {
${themed(BUILT_IN.dark)}
}
:host([data-mode="light"]:not([data-forced])) {
${themed(BUILT_IN.light)}
}
/* A glass theme: its card is see-through, and the element marks the host. A panel
   sunk into the card is then a see-through wash, so what is behind the card shows
   through the panel too. A solid color there would sit on the glass as a block. */
:host([data-glass]:not([data-forced])) {
  --gauge-inset: var(--instrument-inset-glass, rgb(0 0 0 / 0.22));
}
:host([data-glass][data-mode="light"]:not([data-forced])) {
  --gauge-inset: var(--instrument-inset-glass, rgb(0 0 0 / 0.05));
}
/* A forced card is the built-in look: it hands ha-card the built-in frame in place of
   the theme's. The corners stay the theme's. */
:host([data-forced]) {
  --ha-card-background: var(--gauge-card);
  --ha-card-border-color: var(--gauge-line);
  --ha-card-border-width: 1px;
  --ha-card-box-shadow: none;
  --ha-card-backdrop-filter: none;
}
:host([data-forced][data-mode="light"]) {
  --ha-card-box-shadow: 0 1px 2px rgb(15 23 42 / 0.05), 0 10px 30px rgb(15 23 42 / 0.05);
}
`;

const mix = (color: string, amount: number) =>
  `color-mix(in srgb, var(${color}) ${amount}%, transparent)`;

const CARD = `
/* card */
/* Text styles inherit into a shadow root; the card sets its own, so it starts from none.
   height: 100% fills the cell a grid stretches to its row; where the parent sets no
   height it means the content's own height. */
:host { display: block; height: 100%; color-scheme: dark; text-transform: none; letter-spacing: normal; font-style: normal; line-height: normal; text-align: start; }
:host([data-mode="light"]) { color-scheme: light; }
/* The frame is Home Assistant's own ha-card: it draws the background, border, corners
   and shadow from the theme, as it does for the built-in cards. */
ha-card { display: block; box-sizing: border-box; height: 100%; }
/* On a page that is not Home Assistant there is no ha-card element. The frame is then
   drawn here, from the variables ha-card reads and with its defaults. */
ha-card:not(:defined) { background: var(--ha-card-background, var(--gauge-card)); border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--gauge-line)); border-radius: var(--ha-card-border-radius, ${radius("lg")}); box-shadow: var(--ha-card-box-shadow, none); -webkit-backdrop-filter: var(--ha-card-backdrop-filter, none); backdrop-filter: var(--ha-card-backdrop-filter, none); }
/* The mount is the size container: a container's own rules cannot depend on its width. */
.gc-mount { height: 100%; container: gc / inline-size; }

.gc { box-sizing: border-box; height: 100%; min-width: 0; display: flex; flex-direction: column; gap: ${space(3)}; padding: ${space(5)} ${space(6)} ${space(4)}; color: var(--gauge-text); font-family: var(--gauge-mono); font-variant-numeric: tabular-nums; }
.gc *, .gc *::before, .gc *::after { box-sizing: border-box; }

/* A tone is a color for marks. Words take their own, more readable, color below. */
[data-tone="ok"] { --gc-tone: var(--gauge-ok); }
[data-tone="warn"] { --gc-tone: var(--gauge-warn); }
[data-tone="bad"] { --gc-tone: var(--gauge-bad); }
[data-tone="neutral"], [data-tone="info"] { --gc-tone: var(--gauge-ac); }
[data-tone="off"] { --gc-tone: var(--gauge-off); }
.gc-status[data-tone="ok"], .gc-row-value[data-tone="ok"], .gc-foot-row[data-tone="ok"], .gc-pill[data-tone="ok"] { color: var(--gauge-ok-text); }
.gc-status[data-tone="warn"], .gc-row-value[data-tone="warn"], .gc-foot-row[data-tone="warn"], .gc-pill[data-tone="warn"] { color: var(--gauge-warn-text); }
.gc-status[data-tone="bad"], .gc-row-value[data-tone="bad"], .gc-foot-row[data-tone="bad"], .gc-pill[data-tone="bad"] { color: var(--gauge-bad-text); }
.gc-status[data-tone="info"], .gc-row-value[data-tone="info"], .gc-foot-row[data-tone="info"], .gc-pill[data-tone="info"] { color: var(--gauge-hi); }
.gc-status[data-tone="neutral"], .gc-status[data-tone="off"] { color: var(--gauge-muted); }

/* A part a tap opens, or a whole card a tap acts on. The outline shows for the keyboard
   only. A part named only for a hold or a double tap is not a button and keeps the
   default cursor. */
[data-entity][role="button"] { cursor: pointer; border-radius: ${radius("md")}; -webkit-tap-highlight-color: transparent; }
[data-entity][role="button"]:focus-visible { outline: 2px solid var(--ha-color-focus, var(--gauge-ac)); outline-offset: 2px; }
[data-entity][role="button"]:active { opacity: 0.7; }
/* The card's ring is drawn over its content, since a picture would cover an outline. */
.gc[role="button"] { position: relative; cursor: pointer; border-radius: var(--ha-card-border-radius, ${radius("lg")}); -webkit-tap-highlight-color: transparent; }
.gc[role="button"]:focus-visible { outline: none; }
.gc[role="button"]:focus-visible::after { content: ""; position: absolute; inset: 0; z-index: 1; border-radius: inherit; box-shadow: inset 0 0 0 2px var(--ha-color-focus, var(--gauge-ac)); pointer-events: none; }
.gc[role="button"]:active { opacity: 0.85; }
/* A long press is a hold: it neither selects text nor opens the browser's menu. */
.gc[data-hold] { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
/* A sensor with no reading: its number is gray, as its status is. */
[data-off] .gc-value { color: var(--gauge-muted); }
[data-off] .gc-num { fill: var(--gauge-muted); }

/* header */
/* On a narrow card the second part of the name moves to a line of its own before any
   word is broken. */
.gc-head { display: flex; flex-wrap: wrap; align-items: center; gap: ${space(1)} ${space(2)}; min-width: 0; font-size: ${size("s")}; letter-spacing: 0.14em; text-transform: uppercase; color: var(--gauge-muted); }
.gc-dot { flex: none; width: 7px; height: 7px; border-radius: ${radius("circle")}; background: var(--gc-tone); box-shadow: 0 0 0 3px ${mix("--gc-tone", 18)}; }
.gc[data-tone="neutral"] .gc-dot { background: var(--gauge-ok); box-shadow: 0 0 0 3px ${mix("--gauge-ok", 18)}; }
.gc-label, .gc-scope { min-width: 0; overflow-wrap: break-word; }
.gc-sep { color: var(--gauge-sep); }
.gc-scope { color: var(--gauge-hi); }

/* picture */
/* The picture runs to the card's edges, inside the frame's top corners. Two pictures
   lie one over the other: the front one shows, and a change is a fade between them. */
.gc[data-picture] { padding-top: 0; }
.gc .gc-picture { position: relative; overflow: hidden; margin-inline: calc(${space(6)} * -1); background: var(--gauge-inset); border-radius: calc(var(--ha-card-border-radius, ${radius("lg")}) - var(--ha-card-border-width, 1px)) calc(var(--ha-card-border-radius, ${radius("lg")}) - var(--ha-card-border-width, 1px)) 0 0; }
.gc-img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.4s ease; }
.gc-img[data-fit="contain"] { object-fit: contain; }
.gc-img[data-front] { opacity: 1; }
@media (prefers-reduced-motion: reduce) {
  .gc-img { transition: none; }
}
/* The status over the picture. It floats on a picture, so it is solid under any theme. */
.gc-pill { position: absolute; top: ${space(3)}; inset-inline-start: ${space(3)}; max-width: calc(100% - ${space(6)}); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: ${space(1)} ${space(3)}; border: ${HAIRLINE} solid var(--gauge-line); border-radius: ${radius("pill")}; background: var(--gauge-card); color: var(--gauge-muted); font-size: ${size("s")}; line-height: 1.4; letter-spacing: 0.04em; text-transform: uppercase; }
/* The name line under a picture, in the header's place. A long name wraps before the
   value is pushed off the line. */
.gc-title { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: ${space(1)} ${space(3)}; min-width: 0; }
.gc-title-name { flex: 0 1 auto; min-width: 0; overflow-wrap: anywhere; font-family: var(--gauge-sans); font-size: ${size("l")}; font-weight: 600; line-height: 1.3; color: var(--gauge-strong); }
.gc-title-scope { font-family: var(--gauge-sans); font-size: ${size("s")}; color: var(--gauge-soft); }
.gc-title-value { flex: none; display: inline-flex; align-items: baseline; gap: ${space(2)} ${space(3)}; margin-inline-start: auto; }
.gc-title .gc-value { font-size: ${size("3xl")}; }

/* drawing */
.gc svg { display: block; overflow: visible; }
.gc-track { fill: none; stroke: var(--gauge-track); stroke-width: 8; stroke-linecap: round; }
.gc-seg { fill: none; stroke: var(--gc-tone); stroke-width: 8; opacity: 0.38; }
.gc-glow { fill: none; stroke: var(--gauge-ac); stroke-width: 6; opacity: 0.45; filter: blur(3px); }
.gc-arc { fill: none; stroke: var(--gauge-ac-line); stroke-width: 2.5; stroke-linecap: round; }
.gc-halo { fill: var(--gc-tone); opacity: 0.22; }
.gc-dotmark { fill: var(--gc-tone); stroke: var(--gauge-card); stroke-width: 2; }
.gc-dotmark[data-tone="neutral"] { fill: var(--gauge-hi); }
.gc-num { fill: var(--gauge-strong); font-family: var(--gauge-mono); font-weight: 500; }
.gc-numunit { fill: var(--gauge-muted); font-family: var(--gauge-mono); font-size: 10.5px; letter-spacing: 1px; text-transform: uppercase; }
:host([data-mode="light"]) .gc-glow { opacity: 0.3; }

/* semicircle */
.gc-dial { display: flex; flex-direction: column; gap: ${space(3)}; min-width: 0; }
.gc-semi { width: 100%; max-width: 380px; height: auto; margin: 0 auto; }
.gc-semi .gc-track { stroke-width: 10; stroke-linecap: butt; }
.gc-semi .gc-seg { stroke-width: 10; opacity: 0.4; }
.gc-semi .gc-seg[data-on="true"] { opacity: 1; filter: drop-shadow(0 0 6px ${mix("--gc-tone", 55)}); }
.gc-needle { stroke: var(--gauge-strong); stroke-width: 2.25; stroke-linecap: round; }
.gc-tip { fill: var(--gauge-strong); stroke: var(--gauge-card); stroke-width: 1.5; }
.gc-hub { fill: var(--gauge-card); stroke: var(--gauge-strong); stroke-width: 2; }
.gc-tick { fill: var(--gauge-faint); font-family: var(--gauge-mono); font-size: 10.5px; }
.gc-hero { display: flex; align-items: baseline; justify-content: space-between; gap: ${space(2)} ${space(3)}; flex-wrap: wrap; }
.gc-hero-main { display: flex; align-items: baseline; gap: ${space(2)} ${space(3)}; flex-wrap: wrap; min-width: 0; }
.gc-value { font-size: ${size("4xl")}; font-weight: 500; letter-spacing: -0.03em; line-height: 1.1; color: var(--gauge-strong); }
.gc-unit { font-size: ${size("s")}; letter-spacing: 0.12em; text-transform: uppercase; color: var(--gauge-muted); margin-inline-start: calc(${space(2)} * -1); }
.gc-status { font-size: ${size("xs")}; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; }
.gc-hero .gc-status { font-size: ${size("s")}; }
.gc-zones { font-size: ${size("s")}; letter-spacing: 0.08em; text-transform: uppercase; color: var(--gauge-faint); }

/* rings */
.gc-rings { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: ${space(3)} ${space(2)}; }
.gc-ring { display: flex; flex-direction: column; align-items: center; gap: ${space(1)}; min-width: 0; }
.gc-ring svg { width: 100%; max-width: 128px; height: auto; }
.gc-rings[data-count="1"] .gc-ring svg { max-width: 184px; }
.gc-name { font-family: var(--gauge-sans); font-size: ${size("s")}; line-height: 1.35; color: var(--gauge-text); text-align: center; overflow-wrap: anywhere; }
/* Holds the line a status would take, at the status's own size. */
.gc-nostatus { font-size: ${size("xs")}; }
.gc-nostatus::before { content: "\\00a0"; }

/* compare */
.gc-panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: ${space(2)}; }
.gc-panel { min-width: 0; display: flex; flex-direction: column; gap: ${space(2)}; padding: ${space(3)} ${space(4)}; background: var(--gauge-inset); border: ${HAIRLINE} solid var(--gauge-line); border-radius: ${radius("md")}; }
.gc-panel-name, .gc-panel-unit { font-size: ${size("xs")}; letter-spacing: 0.12em; text-transform: uppercase; color: var(--gauge-muted); overflow-wrap: anywhere; }
.gc-panel-name { display: flex; align-items: center; gap: ${space(2)}; }
.gc-panel .gc-value { font-size: ${size("3xl")}; }
.gc-swatch { flex: none; width: 8px; height: 8px; border-radius: 2px; background: currentColor; }
.gc-compare { display: flex; flex-direction: column; gap: ${space(2)}; padding-top: ${space(2)}; }
.gc-bar { position: relative; height: 8px; border-radius: ${radius("pill")}; background: var(--gauge-track); }
/* Zones along the bar. The wrapper clips them to the bar's round ends; the markers, which
   stand taller than the bar, sit outside it. */
.gc-bar-zones { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; }
.gc-bar-zone { position: absolute; top: 0; bottom: 0; background: ${mix("--gc-tone", 38)}; border-left: 2px solid var(--gauge-card); }
.gc-bar-zone[data-first] { border-left: 0; }
.gc-band { position: absolute; top: 0; bottom: 0; background: ${mix("--gauge-ok", 30)}; border-inline: 1px solid ${mix("--gauge-ok", 75)}; }
.gc-marker { position: absolute; top: -7px; width: 3px; height: 22px; margin-left: -1.5px; border-radius: 2px; background: currentColor; box-shadow: 0 0 10px color-mix(in srgb, currentColor 65%, transparent); }
:host([data-mode="light"]) .gc-marker { box-shadow: none; }
/* bar: one reading. Its zone is lit and the rest stand back, as on the dial. The marker
   is the text's color inside a ring of the card's, so it reads on any zone. */
.gc-solo { display: flex; flex-direction: column; gap: ${space(3)}; min-width: 0; }
.gc[data-mode="bar"] .gc-bar-zone { background: ${mix("--gc-tone", 26)}; }
.gc[data-mode="bar"] .gc-bar-zone[data-on="true"] { background: ${mix("--gc-tone", 85)}; }
.gc-marker.gc-marker-solo { color: var(--gauge-strong); box-shadow: 0 0 0 2px var(--gauge-card); }
[data-series="1"] { color: var(--gauge-ac-line); }
[data-series="2"] { color: var(--gauge-series-2); }
[data-series="3"] { color: var(--gauge-series-3); }
[data-series="4"] { color: var(--gauge-series-4); }
.gc-edge { position: absolute; top: 0; transform: translateX(-50%); }
.gc-ends { position: relative; display: flex; justify-content: space-between; gap: ${space(2)}; font-size: ${size("xs")}; letter-spacing: 0.06em; text-transform: uppercase; color: var(--gauge-faint); }

/* rows */
.gc-rows { display: flex; flex-direction: column; }
.gc-row { display: flex; justify-content: space-between; align-items: baseline; gap: ${space(3)}; padding: ${space(2)} 0; border-top: ${HAIRLINE} solid var(--gauge-track); border-radius: 0; }
.gc-row-name { font-family: var(--gauge-sans); font-size: ${size("m")}; color: var(--gauge-soft); }
.gc-row-value { font-size: ${size("m")}; color: var(--gauge-text); text-align: end; overflow-wrap: anywhere; }
/* Under a finger a row is tall enough to hit. */
@media (pointer: coarse) {
  .gc-row[data-entity] { min-height: 44px; align-items: center; }
}

/* footer */
.gc-foot { margin-top: auto; display: flex; justify-content: space-between; align-items: center; gap: ${space(2)} ${space(3)}; flex-wrap: wrap; border-top: ${HAIRLINE} solid var(--gauge-hair); padding-top: ${space(3)}; font-size: ${size("s")}; letter-spacing: 0.08em; text-transform: uppercase; color: var(--gauge-faint); }
/* A row placed in the footer sits at the line's end. */
.gc-foot-row { margin-inline-start: auto; text-align: end; }
@media (pointer: coarse) {
  .gc-foot-row[data-entity] { display: inline-flex; align-items: center; gap: 1ch; min-height: 44px; }
}
.gc-legend { display: inline-flex; align-items: center; gap: ${space(2)}; }
.gc-legend-swatch { width: 14px; height: 8px; border-radius: 2px; background: ${mix("--gauge-ok", 38)}; }

/* a narrow card */
@container gc (max-width: 300px) {
  .gc { padding: ${space(4)} ${space(4)} ${space(3)}; }
  .gc .gc-picture { margin-inline: calc(${space(4)} * -1); }
  .gc-value { font-size: ${size("3xl")}; }
}
`;

/** Everything the card's shadow root needs: the color variables, then the card's rules. */
export const STYLES = `${TOKENS}${CARD}`;
