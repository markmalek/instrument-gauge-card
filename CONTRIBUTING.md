# Contributing to Instrument Gauge Card

Thanks for helping. A bug report with a screenshot and the card's YAML is the most
useful thing you can send. Questions and dashboard showcases go in
[Discussions](https://github.com/markmalek/instrument-gauge-card/discussions), and
security problems go in a
[private report](https://github.com/markmalek/instrument-gauge-card/security/advisories/new)
(see [SECURITY.md](SECURITY.md)). Everyone taking part follows the
[code of conduct](CODE_OF_CONDUCT.md).

## Set up

Needs Node 22.13 or later.

```bash
npm install
npm run check     # lint, typecheck, tests with coverage, and the build
```

`npm run build` writes the card to `dist/instrument-gauge-card.js`. That folder is not
in git: the release workflow builds the file and attaches it to each release.

## How the card is made

The card is plain TypeScript with no framework and no runtime dependency. It builds its
HTML as text and makes the nodes in its shadow root match that text, so a part that did
not change stays the node it was. Keep it that way: a change that adds a framework or a
dependency will not be merged.

| File | What it holds |
| --- | --- |
| `src/index.ts` | What the bundle starts from |
| `src/card/element.ts` | The custom element: config, `hass`, the shadow root, taps, when to draw again |
| `src/card/config.ts` | The YAML's shape, defaults and checks |
| `src/card/editor.ts` | The visual editor's form |
| `src/card/model.ts` | Config and current states into what one card shows |
| `src/card/render.ts` | The model as HTML and inline SVG; escapes every string |
| `src/card/styles.ts` | The color variables and the card's CSS |
| `src/card/status.ts` | Status from a band or from zones; the card's words |
| `src/card/scale.ts` | A value's place on a scale; arc geometry |
| `src/card/format.ts` | Numbers, dates, raw states as words, HTML escaping |
| `src/shared/` | Files every Instrument card uses. **Copies: do not edit them here** |
| `test/repo.test.ts` | Checks on the repository itself: the README, the changelog, the shared files |

### The shared files

`src/shared/` holds copies of files that live in
[instrument-card-template](https://github.com/markmalek/instrument-card-template), so
every Instrument card handles themes and redraws the same way. A test fails when a copy
no longer matches `src/shared/shared.lock.json`. To change one, open the pull request
on the template; `npm run sync:shared` then brings the change here.

### Rules for the stylesheet

- No color is written into a rule. Every color is a `--gauge-*` variable that reads an
  `--instrument-*` variable, then a Home Assistant theme variable, then a built-in
  default (`THEMED` and `BUILT_IN` in `styles.ts`).
- Text sizes, spacing, corners and fonts read Home Assistant's tokens through the
  helpers at the top of `styles.ts`. Numbers inside a drawing are its geometry and stay.
- Nothing may depend on hover, and anything that can be tapped is a button the keyboard
  reaches, at least 44 pixels tall under a finger. A second place to press for a control
  the keyboard already reaches (the picture over a reading) need not be a button too.
- Every string from a config or from Home Assistant goes through `esc()` before it
  becomes HTML.

Tests in `src/card/styles.test.ts` hold the first three.

## Try a change

### In Home Assistant's demo, with no Home Assistant

```bash
npm run demo      # builds the card and serves http://localhost:5174
```

The page runs the card inside Home Assistant's own demo, on made-up sensors, with a
light and dark switch. Opening an entity's dialog does nothing there.

### In a local Home Assistant

With Docker, start a throwaway Home Assistant whose config folder is `./ha`:

```bash
mkdir -p ha/www
docker run --rm -p 8123:8123 -v "$PWD/ha":/config ghcr.io/home-assistant/home-assistant:stable
```

Open `http://localhost:8123`, create a user, then:

1. `npm run build && cp dist/instrument-gauge-card.js ha/www/`
2. Add a dashboard resource (Settings → Dashboards → ⋮ → Resources) with the URL
   `/local/instrument-gauge-card.js` and the type **JavaScript module**.
3. Add the card to a dashboard. Helpers of the type **Number** make sensors to point it
   at.

After each build, copy the file again and reload the tab with the cache off. Check a
visual change in a sections view and a masonry view, in light and dark, under the
default theme and at least one community theme, and at a phone's width.

`ha/` is not in git.

## Tests and coverage

```bash
npm test          # the tests
npm run coverage  # the tests, failing below the thresholds
```

The tests run with Node's own test runner; the element's tests use jsdom. `npm run
coverage` fails when coverage of `src/` drops below the thresholds in `package.json`.
Add a test with new behavior, and raise a threshold when coverage rises well above it;
do not lower one to make a change pass.

jsdom has no layout, so nothing here tests how the card looks. Look at it, as above.

## Pull requests

Changes reach `main` only through a pull request, and CI and the HACS check have to
pass before it can merge. Pull requests are squash-merged, so the title becomes the
commit message: write it as a short command, such as "Add a tick at the target".

- Keep one change per pull request.
- Include before and after screenshots, in dark and light mode, for anything visual.
  Hide anything private in them.
- Add a line to `CHANGELOG.md` under **Unreleased**.
- A new or changed option goes in the README and, where it fits, in the visual editor.

## Releases

Only the maintainer releases. Versions follow [semantic versioning](https://semver.org):
a fix is a patch, a new option is a minor, and a change that breaks an existing config
is a major, with the change and what to do about it at the top of its changelog entry.

1. A pull request sets the new version in `package.json` (`npm version <x.y.z>
   --no-git-tag-version`) and renames the changelog's **Unreleased** heading to it,
   leaving a new empty **Unreleased** above. A test fails if the two disagree.
2. After it merges, the maintainer publishes a GitHub release with the tag `v<x.y.z>`
   and that changelog entry as its notes.
3. The release workflow checks the tag against `package.json`, runs every check, builds
   the card and attaches `instrument-gauge-card.js` to the release.
4. The Marketplace and HACS offer the release to people who have the card installed.
   The catalog is rebuilt every few hours, so it can take that long to show up.

A release that needs a newer Home Assistant sets `homeassistant` in `hacs.json` in the
same pull request, so it is not offered to people on an older version.
