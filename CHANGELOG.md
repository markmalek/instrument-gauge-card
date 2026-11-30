# Changelog

## Unreleased

## 1.1.0

- A picture on top of any shape (`picture`), from an address or an entity, with the
  status written over it. Rules show other pictures by the card's status or by any
  entity's state, and a change fades.
- A new shape, `mode: bar`: one sensor on a bar, with the zone that holds its value lit.
- A new tone, `info`, with its own symbol (◇), for a state worth knowing that is neither
  a fault nor a caution.
- A row can take its tone and a word from `zones`, read against its number, and can be
  drawn at the end of the footer line with `place: footer`.
- `{target}` in the footer text is written as the first reading's target with its unit.
- No change to cards that use none of these.

## 1.0.0

- First release: a sensor on a dial, a ring or a comparison bar, with a status from a
  target range or from named zones, rows of other entities under the gauge, a visual
  editor, taps that open an entity's dialog, and colors, sizes and fonts from the
  Home Assistant theme in light and dark.
