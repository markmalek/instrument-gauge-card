# Instrument Gauge Card

A Home Assistant dashboard card that shows a number from any sensor on a dial, a ring or
a bar, with a status you can read without relying on color.

- Four shapes: a **dial** or a **bar** for one sensor, **rings** for one sensor or a
  group, and a **comparison bar** that puts several sensors on one scale.
- A status for each reading, from a target range or from zones you name: a symbol and a
  word as well as a color.
- An optional **picture** on top with the status written over it. It can change with
  the status or with any entity: a wilted plant when the soil is dry, a night picture
  after sunset.
- Follows your theme in light and dark, and sits in the same frame as the built-in cards.
- A visual editor, so you can set it up without YAML.
- One JavaScript file with no dependencies. It loads nothing from the network but a
  picture you give it.

[![Open your Home Assistant instance and open this repository inside the Marketplace or HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=markmalek&repository=instrument-gauge-card&category=plugin)

## Screenshots

<img width="49%" alt="A dial, a ring, a group of rings, a comparison bar and three bars with a picture, in dark mode" src="https://raw.githubusercontent.com/markmalek/instrument-gauge-card/main/assets/modes-dark.png" /> <img width="49%" alt="The same cards in light mode" src="https://raw.githubusercontent.com/markmalek/instrument-gauge-card/main/assets/modes-light.png" />

These are the card under Home Assistant's default theme, on a made-up greenhouse. Try it
in your browser: [live demo](https://markmalek.github.io/instrument-gauge-card/).

## What it needs

- **Home Assistant 2026.5 or later.** It is tested on 2026.5 and 2026.11; the
  Marketplace and HACS do not offer it to an older version.
- **Entities:** any entity whose state is a number, such as a `sensor` or an
  `input_number`. Rows under the gauge can show any entity or attribute.
- **No integration** and no other card.

## Install

### With the Marketplace or HACS

1. Click the button above, or add the repository by hand:
   - **Home Assistant 2026.11 and later (Marketplace):** Marketplace → **Add from
     link**, and paste `https://github.com/markmalek/instrument-gauge-card`.
   - **HACS:** ⋮ menu → **Custom repositories**, add the same link with the type
     **Dashboard**.
2. Open **Instrument Gauge Card** and install it. The dashboard resource is added for
   you.
3. Reload the browser tab.

### By hand

1. Download `instrument-gauge-card.js` from the
   [latest release](https://github.com/markmalek/instrument-gauge-card/releases/latest).
2. Copy it to the `www` folder next to your `configuration.yaml`.
3. Add a dashboard resource (Settings → Dashboards → ⋮ → Resources) with the URL
   `/local/instrument-gauge-card.js` and the type **JavaScript module**.

## Add it to a dashboard

Edit a dashboard, choose **Add card** and search for **Instrument Gauge**. The form
covers the options most cards need; **Show code editor** takes any of the options below.

<img width="60%" alt="The card's visual editor with its Picture group open: the address, an entity, the shape, the fit, the status switch and the rules, with a live preview beside the form" src="https://raw.githubusercontent.com/markmalek/instrument-gauge-card/main/assets/editor.png" />

The form turns itself off, and Home Assistant shows the code editor, for a config it
cannot show: `entities` or `rows` written as entity ids alone (write each as
`- entity: sensor.name` to use the form), `band: attributes`, or a `picture` written
as an address alone (write `picture: { image: … }`).

## Shapes

### `semicircle`: one sensor on a dial

```yaml
type: custom:instrument-gauge-card
mode: semicircle
name: Greenhouse
scope: Air
entity: sensor.greenhouse_temperature
min: 5
max: 40
decimals: 1
zones:
  - { to: 15, tone: bad, label: Cold }
  - { to: 28, tone: ok, label: Growing }
  - { to: 33, tone: warn, label: Warm }
  - { tone: bad, label: Hot }
rows:
  - { entity: sensor.greenhouse_humidity, name: Humidity }
  - entity: binary_sensor.greenhouse_vent
    name: Roof vent
    map: { "on": Open, "off": Closed }
    tones: { "on": ok }
```

The zone that holds the value is lit, a needle points at the value, and the zone's word
sits beside the number. With a `band` and no `zones` the dial shows Low, In range and
High. With neither it is one arc in the accent color.

### `bar`: one sensor on a bar

```yaml
type: custom:instrument-gauge-card
mode: bar
name: Fern
entity: sensor.fern_soil_moisture
min: 0
max: 100
zones:
  - { to: 35, tone: bad, label: Needs water }
  - { to: 60, tone: ok, label: Ideal }
  - { tone: info, label: Let dry }
footer: "Ideal {target}"
```

The zones run along the bar with the number where each one ends written underneath. The
zone that holds the value is lit, a marker stands at the value, and the zone's word sits
beside the number. With a `band` and no `zones` the bar draws the target range and
writes it between the ends. It is the shape that goes best under a
[picture](#picture).

### `ring`: one sensor, or a group

```yaml
type: custom:instrument-gauge-card
mode: ring
name: Growing conditions
entities:
  - entity: sensor.greenhouse_humidity
    name: Humidity
    min: 0
    max: 100
    band: { min: 50, max: 75 }
  - entity: sensor.greenhouse_co2
    name: CO₂
    min: 300
    max: 1500
    zones:
      - { to: 400, tone: warn, label: Low }
      - { to: 1000, tone: ok, label: Good }
      - { tone: warn, label: High }
  - entity: sensor.greenhouse_soil_moisture
    name: Soil moisture
    min: 0
    max: 100
    band: { min: 35, max: 60 }
```

Each ring draws its target range, an arc from the start of the scale to the value, and
a dot at the value in the status color. A group wraps to fit the card's width, or uses
`columns`. A group's header says how many readings are out of range.

### `compare`: several sensors on one scale

```yaml
type: custom:instrument-gauge-card
mode: compare
name: Thermometers
scope: Three probes
min: 10
max: 35
decimals: 1
band: { min: 18, max: 28 }
entities:
  - { entity: sensor.bench_probe_temperature, name: Bench }
  - { entity: sensor.door_probe_temperature, name: Door }
  - { entity: sensor.roof_probe_temperature, name: Roof }
```

Each entity gets a panel with its value and a marker on the bar. From the second entity
on, the panel also shows the difference from the first. All markers share the card's
`min`, `max`, `band` and `zones`. With `band: attributes` the band comes from the first
entity that has the attributes.

The bar can be plain, carry one band, or carry several:

- **No band.** Leave out `band` and `zones`: the markers sit on a plain bar.
- **One band.** `band: { min, max }` draws the target range.
- **Several bands.** `zones` draws each zone as a band along the bar, with the number
  where each zone ends written underneath. Zones win over a band.

## Options

| Option | Default | What it does |
|---|---|---|
| `mode` | `ring` | `semicircle`, `bar`, `ring` or `compare` |
| `entity` | | One entity |
| `entities` | | A list: one entity for a semicircle or a bar, up to 12 for rings, up to 4 for compare. An entry is an entity id or an object (below) |
| `name` | the first entity's name | The card's label |
| `scope` | | The second part of the label. A ring group fills it in with a count when left out |
| `min`, `max` | see [Scale](#scale) | The ends of the scale |
| `band` | | The target range: `{ min, max }`, or `attributes` to read the entity's `min` and `max` attributes |
| `zones` | | Named parts of the scale: `[{ to, tone, label, color }]`, rising. Zones win over a band (below) |
| `show_zones` | `true` | `false` keeps the zones' words and leaves their bands off the dial, ring or bar |
| `unit` | the entity's unit | |
| `decimals` | by size | Digits after the point, 0 to 6 |
| `rows` | | Other entities listed under the gauge (below) |
| `near` | `0.1` | How close to a band's edge counts as near the limit, as a share of the band's width (0 to 0.5) |
| `columns` | wraps to fit | Columns in a ring group, 1 to 12 |
| `picture` | | A picture on top of the card, with the status over it ([below](#picture)) |
| `footer` | | A few words in the footer. `{target}` in them is written as the first reading's target with its unit: the span of its `ok` zones, or its band (`footer: "Ideal {target}"` reads "Ideal 35 – 60 %") |
| `labels` | English | Replaces the card's own words (below) |
| `color_scheme` | `auto` | `auto` follows the theme. `dark` or `light` uses the card's built-in colors |
| `tap_action` | `{ action: more-info }` | What a tap does: `more-info` opens the dialog of the reading or row tapped, `navigate` goes to `navigation_path`, `none` does nothing ([below](#taps-holds-and-the-keyboard)) |
| `hold_action` | `{ action: none }` | What a press held for half a second does, with the same choices |
| `double_tap_action` | `{ action: none }` | What a double tap does, with the same choices |

`min`, `max`, `band`, `zones`, `unit` and `decimals` on the card apply to every entity
that does not set its own.

**An entity** may be `{ entity, name, unit, decimals, min, max, band, zones, color }`.
`color` sets a compare marker's color.

**A row** may be `{ entity, name, attribute, unit, decimals, map, tones, zones, place, format }`:

- `attribute` shows that attribute instead of the state. A list is joined with commas.
- `map` turns a raw state into the text shown: `{ "on": Open, "off": Closed }`.
- `tones` gives a raw state a tone: `{ "on": warn }`.
- `zones` gives a number a tone and a word, as a gauge's zones do: the zone that holds
  the row's value sets its tone and symbol, and its `label` is written before the value
  ("◆ Low · 1.1 V"). A zone here takes no `color`. `tones` wins for a state it names.
- `place: footer` draws the row at the end of the footer line instead of on a line of
  its own, as its name and value ("Battery 1.6 V"). When its zone gives a word, the
  word takes the name's place. One row may be placed there.
- `format: date` shows a state that holds a date as "Nov 12, 2026" in the reader's
  language, and `format: datetime` adds the time. Use it for an `input_datetime`, a
  date sensor or a timestamp sensor. A date with no offset keeps its clock time; a
  timestamp is shown in the reader's time zone. A state that is not a date, such as
  `unavailable`, is shown as it would be without `format`.

Quote `"on"` and `"off"` in YAML, or they are read as true and false.

### Zones

A zone is `{ to, tone, label, color }`:

- `to`: where the zone ends, in the unit the card shows. Each zone starts where the one
  before ended; the first starts at `min`, and the last may leave `to` out to run to
  `max`.
- `tone`: `ok`, `warn`, `bad`, `info` or `neutral`. It gives the status its symbol and
  its color, and the zone its color on the scale. `info` is for a state worth knowing
  that is neither a fault nor a caution: it is drawn in the accent color with its own
  symbol. `neutral` draws the zone in the accent color and gives the word no symbol.
- `label`: the word shown when a value is in the zone. Optional.
- `color`: the zone's own color on the scale, in place of its tone's. Optional. Any
  plain CSS color: a name (`teal`), a hex value (`"#2dd4bf"`), a function
  (`rgb(45, 212, 191)`) or a variable of your theme (`var(--accent-color)`). Quote a
  hex value in YAML, or the `#` starts a comment. The status word and symbol keep the
  tone's color, so they stay readable on the card.

```yaml
zones:
  - { to: 18, tone: neutral, label: Cold, color: "#38bdf8" }
  - { to: 24, tone: ok, label: Comfortable }
  - { tone: warn, label: Warm, color: var(--orange-color) }
```

A dial and a bar light the zone that holds the value. A ring and a comparison bar draw
every zone at the same strength, since a comparison holds several values at once.

### Scale

With `min` and `max` unset, a card that has a band uses the band with half its width
added on each side (not below zero when the band is not), and a card with no band uses
0 to 100.

## Picture

```yaml
type: custom:instrument-gauge-card
mode: bar
name: Fern
entity: sensor.fern_soil_moisture
min: 0
max: 100
zones:
  - { to: 35, tone: bad, label: Needs water }
  - { to: 60, tone: ok, label: Ideal }
  - { tone: info, label: Let dry }
picture:
  image: /local/plants/fern.jpg
  aspect_ratio: "3:4"
  rules:
    - image: /local/plants/fern-night-dry.jpg
      tone: bad
      entity: sun.sun
      state: below_horizon
    - image: /local/plants/fern-dry.jpg
      tone: bad
    - image: /local/plants/fern-night.jpg
      entity: sun.sun
      state: below_horizon
footer: "Ideal {target}"
rows:
  - entity: sensor.fern_probe_battery
    name: Battery
    decimals: 1
    place: footer
    zones:
      - { to: 1.1, tone: warn, label: Low }
      - { tone: neutral }
```

`picture: /local/plants/fern.jpg` alone is short for `picture: { image: … }`.

| Option | Default | What it does |
|---|---|---|
| `image` | | The picture's address: a path such as `/local/plants/fern.jpg`, or an `https://` address. Nothing else is accepted, an address on another site with no `https://` included |
| `entity` | | An entity whose own picture is shown: an `image.` or `camera.` entity, a person, a media player. `image` stands in while it has none |
| `aspect_ratio` | `4:3`, or `21:9` on a wide card | The picture's shape, width to height: `4:3`, `3/4`, `16x9` or a number, from `1:5` to `5:1` |
| `fit` | `cover` | `cover` fills the frame and crops. `contain` shows all of the picture |
| `status` | `true` | `false` leaves the status off the picture and writes it under it |
| `rules` | | Other pictures, each shown while its conditions hold (below) |

A card with a picture is laid out a little differently:

- The picture runs across the top of the card.
- The status is written over its corner: the reading's own, or on a card with several
  readings the card's as a whole ("2 out of range").
- The card's name is written under the picture, in larger type, with `scope` after it.
  A dial and a bar put their value on that line.
- A press on the picture opens the entity, on a card with one entity.

A `picture` with no `image`, no `entity` and no `rules` is no picture: the card draws
as it would without the option.

Every shape takes a picture. A wide card (a comparison, or more than two rings) uses a
wide picture unless `aspect_ratio` says otherwise.

### Pictures that change

Each rule is another picture and the conditions for showing it:

- `image`: the picture's address. Required.
- `tone`: the card's status must be this tone, or one of a list: `ok`, `warn`, `bad`,
  `info`, `neutral`, or `off` for a sensor with no reading. A gauge with no band and no
  zones has no status, so a rule with a `tone` never matches on it.
- `entity` and `state`: this entity's state must be this text, or one of a list. Use
  `sun.sun` or a schedule for the time of day: the card has no clock of its own. Quote
  `"on"` and `"off"`, or write them bare: both are read as the states.

A rule needs a `tone`, an `entity` with a `state`, or both, and every condition it gives
must hold. The first rule that matches wins, so put the most specific first. With no
match the card shows the `entity`'s picture, then `image`. Up to 50 rules.

A new picture loads behind the old one and fades in once it has loaded, so the frame is
never blank. The fade is skipped for a reader whose system asks for reduced motion.

### When a picture cannot load

A picture that fails to load is passed over: the next rule that matches is shown, then
the default. With nothing left the card draws as it would with no `picture` at all, so
a dashboard works before its pictures exist. The card tries an address again when its
config changes or the page is reloaded.

Files under `/local/` (your `config/www` folder) are served without a sign-in. Do not
put a picture there that should stay private.

## Status

Status is a symbol and a word as well as a color.

From a `band`:

| Value | Status |
|---|---|
| below the band | ▼ Low |
| above the band | ▲ High |
| inside, within `near` of an edge | ◆ Near limit |
| inside otherwise | ● In range |

An edge that sits at the end of the scale is not a limit: a reading of 0 on a 0 to 0.3
band is In range.

From `zones`, the zone that holds the value gives the tone and the word: ● for `ok`,
◆ for `warn`, ◇ for `info`, and for `bad` ▼ below every `ok` zone, ▲ above every one,
■ otherwise.
A zone may reach past the end of the scale: it is drawn up to the end, and still holds
a reading beyond it.

With no band and no zones the gauge is plain and shows no status.

A sensor that is missing, unavailable or not a number shows "—" and ○ Unavailable, in
gray.

## Taps, holds and the keyboard

`tap_action`, `hold_action` and `double_tap_action` take Home Assistant's own action
shape, so a config written for a built-in card works here. Each is one of:

- `{ action: more-info }`: open the dialog of the reading or row pressed.
- `{ action: navigate, navigation_path: /lovelace/plants }`: go to another view or
  dashboard. Home Assistant moves there as it does for its own cards, without loading
  the page again. `navigation_replace: true` replaces the page in the browser's history
  in place of adding one. A `navigate` with no `navigation_path` is an error on the card.
- `{ action: none }`: nothing.

By default a tap on a reading or a row opens that entity's more-info dialog. Each one is
a button: Tab reaches it, and Enter or Space opens it. On a touch screen a row is at
least 44 pixels tall.

With `tap_action: navigate` the whole card is one button instead: a tap anywhere on it,
or Enter or Space once Tab has reached it, goes to the path. A plant's card that opens
the plant's own view:

```yaml
type: custom:instrument-gauge-card
mode: bar
entity: sensor.fern_soil_moisture
name: Fern
zones:
  - { to: 20, tone: bad, label: Dry }
  - { to: 45, tone: ok, label: Ideal }
  - { tone: info, label: Too wet }
tap_action:
  action: navigate
  navigation_path: /greenhouse/fern
hold_action:
  action: more-info
```

Here a hold still opens the moisture sensor's dialog.

- A hold is a press kept down for half a second without moving. It does not select text
  or open the browser's menu.
- With a `double_tap_action`, a single tap waits a quarter of a second to see whether a
  second one follows, as on Home Assistant's own cards. Both taps must land on the same
  reading or row, or anywhere on a card whose tap navigates. A hold or a double tap with
  nothing to open, away from any reading, counts as a tap.
- The pointer cursor shows only where a tap does something. `tap_action: { action: none }`
  leaves nothing on the card to tap or to reach with Tab.
- The keyboard gives a tap only. A hold and a double tap need a pointer or a finger.

## Size

- **Sections view:** the card takes half a section, or all of it for a comparison or a
  group of more than two rings. Half a section is also its least width. Its height
  follows its content, a picture included.
- **Masonry view:** the card reports a height that fits its shape, its rows and its
  picture.
- Where a layout gives its cell more height, as a grid does for the shorter cards in a
  row, the card fills the cell and its footer moves to the bottom, so the cards in a
  row end on one line.

## Colors and themes

The card's frame is Home Assistant's own, so its background, border, corners and shadow
come from your theme as they do for the built-in cards. Spacing, text sizes, corners
and fonts read Home Assistant's design tokens.

Each color the card draws with reads, in order:

1. an `--instrument-*` variable, if your theme sets it (the
   [Instrument](https://github.com/markmalek/ha-instrument-theme) theme sets them all);
2. a standard Home Assistant theme variable;
3. a built-in value for dark or light.

| The card's color | `--instrument-*` | Home Assistant variable |
|---|---|---|
| Text and numbers | `text`, `strong` | `--primary-text-color` |
| Soft text, labels | `soft`, `muted`, `faint` | `--secondary-text-color` |
| Lines and the empty scale | `line`, `hair`, `track` | `--divider-color` |
| A panel sunk into the card | `inset` | `--secondary-background-color` |
| The solid color behind cut-out marks | `card` | `--card-background-color` |
| Accent: the arc, the first marker, and the `info` and `neutral` tones | `ac`, `ac-line`, `hi` | `--primary-color` |
| Good | `live`, `up` | `--success-color` |
| Warning | `warn`, `warn-text` | `--warning-color` |
| Bad | `danger`, `down` | `--error-color` |
| Unavailable | `off` | `--state-unavailable-color` |
| The `/` in the label | `sep` | `--disabled-text-color` |
| Second, third and fourth markers | `cyan`, `series-3`, `series-4` | `--color-4`, `--color-5`, `--color-2` |

To point the card at a color of your own, set the `--instrument-*` name in your theme
(without the leading dashes, as themes write variables):

```yaml
My theme:
  instrument-danger: "#b91c1c"
  instrument-ac: var(--accent-color)
```

This is also how to use a theme that sets only Home Assistant's newer `--ha-color-*`
tokens for status colors, which the card does not read by itself:

```yaml
  instrument-danger: var(--ha-color-fill-danger-loud-resting)
```

Dark or light is judged from the theme's own colors: text lighter than the card means
dark. Home Assistant reports a dark mode only for themes that declare one, and many
community themes are one fixed palette, so its answer is only the fallback.

Under a glass theme, one whose `ha-card-background` is see-through, the panels sunk
into the card are a see-through wash too. A theme can set that wash with
`instrument-inset-glass`.

`color_scheme: dark` or `color_scheme: light` on a card skips the theme's colors and
uses the built-in ones.

## Words

`labels` replaces any of the card's words, for another language or other wording:

```yaml
labels:
  in_range: Im Bereich
  near_limit: Nahe am Grenzwert
  high: Hoch
  low: Niedrig
  unavailable: Nicht verfügbar
  target_range: Zielbereich
  target: Ziel
  out_of_range: "{n} außerhalb"
  near_limits: "{n} nahe am Grenzwert"
  versus: "ggü. {name}"
```

`{n}` is a count and `{name}` is the first marker's name on a compare card. Numbers are
written for Home Assistant's language.

## Help

- Something looks wrong, or an idea:
  [open an issue](https://github.com/markmalek/instrument-gauge-card/issues/new/choose).
- A question, or a dashboard to show:
  [Discussions](https://github.com/markmalek/instrument-gauge-card/discussions).
- After an update the card looks unchanged: reload the browser tab, or clear the
  companion app's frontend cache (Settings → Companion app → Debugging).

<!-- ha-marketplace:exclude-start -->

## Contributing

See [CONTRIBUTING.md](https://github.com/markmalek/instrument-gauge-card/blob/main/CONTRIBUTING.md)
for how to build the card, run it against a local Home Assistant and send a change, and
[CHANGELOG.md](https://github.com/markmalek/instrument-gauge-card/blob/main/CHANGELOG.md)
for what each release changed.

<!-- ha-marketplace:exclude-end -->

## License

[MIT](https://github.com/markmalek/instrument-gauge-card/blob/main/LICENSE)
