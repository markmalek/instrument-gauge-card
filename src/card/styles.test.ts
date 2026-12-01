import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILT_IN, STYLES, THEMED } from "./styles";

test("every color is a --gauge variable that reads the theme first", () => {
  assert.match(STYLES, /:host \{[^}]*--gauge-card: #10151f;/);
  assert.match(STYLES, /:host\(\[data-mode="light"\]\) \{[^}]*--gauge-card: #ffffff;/);
  assert.match(
    STYLES,
    /--gauge-card: var\(--instrument-card, var\(--card-background-color, #10151f\)\);/,
  );
  assert.match(STYLES, /--gauge-ok: var\(--instrument-live, var\(--success-color, #2dd4bf\)\);/);
  assert.match(
    STYLES,
    /--gauge-bad-text: var\(--instrument-down, var\(--error-color, #fda4af\)\);/,
  );
});

test("no color is left without a Home Assistant variable behind it", () => {
  // Under a theme that is not Instrument, a color with nothing to read would be the
  // built-in one whatever the theme.
  assert.deepEqual(Object.keys(THEMED).sort(), Object.keys(BUILT_IN.dark).sort());
  for (const [key, { ha }] of Object.entries(THEMED)) {
    assert.match(ha, /^--[a-z0-9-]+$/, `--gauge-${key} reads a theme variable`);
  }
  assert.match(STYLES, /--gauge-series-2: var\(--instrument-cyan, var\(--color-4, #22d3ee\)\);/);
  // Home Assistant's third chart color is a red, which on this card would read as bad.
  assert.equal(STYLES.includes("--color-3"), false);
  assert.match(
    STYLES,
    /--gauge-sep: var\(--instrument-sep, var\(--disabled-text-color, #4a5568\)\);/,
  );
  assert.match(
    STYLES,
    /--gauge-off: var\(--instrument-off, var\(--state-unavailable-color, #5d6a80\)\);/,
  );
});

test("a sunken panel follows another theme's second surface", () => {
  // Under a theme that is not Instrument, a built-in near-black panel on that theme's
  // card would look like a hole.
  assert.match(
    STYLES,
    /--gauge-inset: var\(--instrument-inset, var\(--secondary-background-color, #0c1119\)\);/,
  );
});

test("every color the card defines is one it draws with", () => {
  const rules = STYLES.split("/* card */")[1];
  for (const key of Object.keys(BUILT_IN.dark)) {
    assert.ok(rules.includes(`var(--gauge-${key})`), `--gauge-${key} is used`);
  }
});

test("the card's own rules use no raw color and no --jv name", () => {
  const rules = STYLES.split("/* card */")[1];
  assert.ok(rules, "the card rules follow a /* card */ marker");
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(rules), false);
  assert.equal(STYLES.includes("--jv-"), false);
});

test("dark and light define the same keys", () => {
  assert.deepEqual(Object.keys(BUILT_IN.dark).sort(), Object.keys(BUILT_IN.light).sort());
});

test("a status tone sets its text color, and a forced card ignores the theme", () => {
  assert.match(STYLES, /\[data-tone="warn"\] \{[^}]*color: var\(--gauge-warn-text\)/);
  assert.match(STYLES, /:host\(:not\(\[data-forced\]\)\)/);
});

test("the frame is Home Assistant's ha-card, and the card paints none of its own", () => {
  const rules = STYLES.split("/* card */")[1];
  const inner = rules.match(/\.gc \{[^}]*\}/)?.[0] ?? "";
  for (const property of ["background", "border", "border-radius", "box-shadow"]) {
    assert.equal(new RegExp(`[ ;]${property}:`).test(inner), false, `.gc sets no ${property}`);
  }
  assert.match(rules, /ha-card \{[^}]*height: 100%;/);
});

test("on a page without ha-card the frame is drawn from the variables ha-card reads", () => {
  const rules = STYLES.split("/* card */")[1];
  const bare = rules.match(/ha-card:not\(:defined\) \{[^}]*\}/)?.[0] ?? "";
  for (const line of [
    "background: var(--ha-card-background, var(--gauge-card));",
    "border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--gauge-line));",
    "border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg, 12px));",
    "box-shadow: var(--ha-card-box-shadow, none);",
    "backdrop-filter: var(--ha-card-backdrop-filter, none);",
  ]) {
    assert.ok(bare.includes(line), line);
  }
});

test("a forced card hands ha-card the built-in frame, and light mode its shadow", () => {
  const forced = STYLES.match(/:host\(\[data-forced\]\) \{[^}]*\}/)?.[0] ?? "";
  for (const line of [
    "--ha-card-background: var(--gauge-card);",
    "--ha-card-border-color: var(--gauge-line);",
    "--ha-card-border-width: 1px;",
    "--ha-card-box-shadow: none;",
    "--ha-card-backdrop-filter: none;",
  ]) {
    assert.ok(forced.includes(line), line);
  }
  assert.match(
    STYLES,
    /:host\(\[data-forced\]\[data-mode="light"\]\) \{[^}]*--ha-card-box-shadow: 0 1px 2px/,
  );
  // A card that follows the theme sets none of ha-card's variables.
  const themed = STYLES.match(/:host\(:not\(\[data-forced\]\)\) \{[^}]*\}/)?.[0] ?? "";
  assert.equal(themed.includes("--ha-card-"), false);
});

test("under a glass theme the sunken panels are a see-through wash", () => {
  // A solid panel on a glass card is a dark block: what is behind the card must show
  // through the panel too. The element marks the host when the theme's card is glass.
  const dark = STYLES.match(/:host\(\[data-glass\]:not\(\[data-forced\]\)\) \{[^}]*\}/)?.[0] ?? "";
  const light =
    STYLES.match(
      /:host\(\[data-glass\]\[data-mode="light"\]:not\(\[data-forced\]\)\) \{[^}]*\}/,
    )?.[0] ?? "";
  // A theme may set the wash itself; the built-in one is behind it.
  const wash = /--gauge-inset: var\(--instrument-inset-glass, rgb\(0 0 0 \/ 0\.\d+\)\);/;
  assert.match(dark, wash);
  assert.match(light, wash);
  // The glass rules come after the theme's, or the theme's solid color would win.
  const themed = STYLES.indexOf("--gauge-inset: var(--instrument-inset,");
  assert.ok(themed !== -1 && STYLES.indexOf(dark) > themed);
  assert.ok(STYLES.indexOf(light) > STYLES.indexOf(dark));
  // A forced card and a solid theme keep the panel color they had.
  const rules = STYLES.split("/* card */")[1];
  assert.match(rules, /\.gc-panel \{[^}]*background: var\(--gauge-inset\);/);
});

test("the card fills the cell a layout gives it, with its footer at the bottom", () => {
  // A grid stretches the cell to the row's height. Every box from the element down to
  // the card's frame must pass that height on, or cards in one row end at different
  // heights. Where the parent sets no height, 100% is the content's own height.
  const rules = STYLES.split("/* card */")[1];
  assert.match(rules, /:host \{[^}]*display: block;[^}]*height: 100%;/);
  assert.match(rules, /\.gc-mount \{[^}]*height: 100%;/);
  assert.match(rules, /\.gc \{[^}]*height: 100%;[^}]*flex-direction: column;/);
  assert.match(rules, /\.gc-foot \{[^}]*margin-top: auto;/);
});

test("a zone on the comparison bar takes its tone's color, or the one it is given", () => {
  const rules = STYLES.split("/* card */")[1];
  // Drawn with the same variable a tone sets and a zone's own color replaces.
  assert.match(
    rules,
    /\.gc-bar-zone \{ position: absolute; top: 0; bottom: 0; background: color-mix\(in srgb, var\(--gc-tone\) 38%, transparent\);/,
  );
  // Clipped to the bar's round ends, while the markers stand outside the clip.
  assert.match(
    rules,
    /\.gc-bar-zones \{ position: absolute; inset: 0; border-radius: inherit; overflow: hidden; \}/,
  );
  assert.match(rules, /\.gc-edge \{ position: absolute; top: 0; transform: translateX\(-50%\); \}/);
  assert.match(rules, /\.gc-ends \{ position: relative;/);
});

test("sizes, spacing, corners and fonts read Home Assistant's tokens", () => {
  const rules = STYLES.split("/* card */")[1];
  // Each token carries its own default, for a Home Assistant that does not have it.
  assert.match(rules, /\.gc \{[^}]*gap: var\(--ha-space-3, 12px\);/);
  assert.match(rules, /\.gc-value \{ font-size: var\(--ha-font-size-4xl, 32px\);/);
  assert.match(rules, /\.gc-panel \{[^}]*border-radius: var\(--ha-border-radius-md, 8px\);/);
  assert.match(rules, /\.gc-row \{[^}]*border-top: var\(--ha-border-width-sm, 1px\) solid/);
  assert.match(STYLES, /--gauge-mono: var\(--ha-font-family-code, /);
  assert.match(STYLES, /--gauge-sans: var\(--ha-font-family-body, /);
  // Outside a drawing, no font size is a bare pixel value.
  const outside = rules
    .split("\n")
    .filter((line) => !/^\.gc-(numunit|tick) /.test(line))
    .join("\n");
  assert.equal(/font-size: [\d.]+px/.test(outside), false);
});

test("a part that opens its entity can be reached by key and by finger", () => {
  const rules = STYLES.split("/* card */")[1];
  assert.match(rules, /\[data-entity\]\[role="button"\] \{[^}]*cursor: pointer;/);
  assert.match(rules, /\[data-entity\]\[role="button"\]:focus-visible \{[^}]*outline: 2px solid/);
  // A card whose tap navigates is one button, with the same pointer and outline.
  assert.match(rules, /\.gc\[role="button"\] \{[^}]*cursor: pointer;/);
  // Its ring lies over the content: a picture would cover an outline.
  assert.match(
    rules,
    /\.gc\[role="button"\]:focus-visible::after \{[^}]*z-index: 1;[^}]*box-shadow: inset 0 0 0 2px/,
  );
  // The pointer shows only on a button: a part named for a hold alone keeps the default.
  assert.equal(/\[data-entity\] \{[^}]*cursor/.test(rules), false);
  // A card with a hold keeps a long press from selecting text or opening a menu.
  assert.match(rules, /\.gc\[data-hold\] \{[^}]*-webkit-touch-callout: none;/);
  assert.match(
    rules,
    /@media \(pointer: coarse\) \{\s*\.gc-row\[data-entity\] \{[^}]*min-height: 44px;/,
  );
  // Nothing on the card depends on a pointer hovering over it.
  assert.equal(rules.includes(":hover"), false);
});

test("a sensor with no reading is gray", () => {
  const rules = STYLES.split("/* card */")[1];
  assert.match(rules, /\[data-tone="off"\] \{ --gc-tone: var\(--gauge-off\); \}/);
  assert.match(rules, /\[data-off\] \.gc-value \{ color: var\(--gauge-muted\); \}/);
});

test("a picture's pill is solid and takes its tone's text color", () => {
  const rules = STYLES.split("/* card */")[1];
  // It floats on a picture, so it is the card's own color, never a see-through wash.
  assert.match(rules, /\.gc-pill \{[^}]*background: var\(--gauge-card\);/);
  for (const [tone, color] of [
    ["ok", "ok-text"],
    ["warn", "warn-text"],
    ["bad", "bad-text"],
    ["info", "hi"],
  ]) {
    assert.match(
      rules,
      new RegExp(
        `\\.gc-pill\\[data-tone="${tone}"\\][^{]*\\{ color: var\\(--gauge-${color}\\); \\}`,
      ),
      tone,
    );
  }
});

test("pictures fade, and not for a reader who asks for less motion", () => {
  const rules = STYLES.split("/* card */")[1];
  assert.match(rules, /\.gc-img \{[^}]*opacity: 0;[^}]*transition: opacity 0\.4s/);
  assert.match(rules, /\.gc-img\[data-front\] \{ opacity: 1; \}/);
  assert.match(
    rules,
    /@media \(prefers-reduced-motion: reduce\) \{\s*\.gc-img \{ transition: none; \}/,
  );
  assert.match(rules, /\.gc-img\[data-fit="contain"\] \{ object-fit: contain; \}/);
});

test("a picture reaches the card's edges at either padding", () => {
  const rules = STYLES.split("/* card */")[1];
  // The picture pulls out by the card's own side padding, which a narrow card shrinks.
  const side = (block: string) => block.match(/\.gc \{[^}]*padding: [^;]*;/)?.[0] ?? "";
  const pull = (block: string) =>
    block.match(/\.gc \.gc-picture \{[^}]*margin-inline: calc\((var\([^)]*\)) \* -1\);/)?.[1];
  const narrow = rules.slice(rules.indexOf("@container gc (max-width: 300px)"));
  const wide = rules.slice(0, rules.indexOf("@container gc (max-width: 300px)"));
  assert.ok(pull(wide) && side(wide).includes(` ${pull(wide)} `), "wide");
  assert.ok(pull(narrow) && side(narrow).includes(` ${pull(narrow)} `), "narrow");
});

test("a footer row under a finger keeps the space between its symbol and its word", () => {
  const rules = STYLES.split("/* card */")[1];
  // As a flex box, for its height, it would drop the space after the symbol: a gap holds it.
  assert.match(rules, /\.gc-foot-row\[data-entity\] \{[^}]*display: inline-flex;[^}]*gap: 1ch;/);
});

test("under a picture the scope follows the name, and the value keeps to the line's end", () => {
  const rules = STYLES.split("/* card */")[1];
  // A name that grew to fill the line would push the scope to the far side.
  assert.match(rules, /\.gc-title-name \{ flex: 0 1 auto;/);
  assert.match(rules, /\.gc-title-value \{[^}]*margin-inline-start: auto;/);
});
