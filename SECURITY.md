# Security

Instrument Gauge Card is JavaScript that runs in your browser as part of your Home
Assistant dashboards, with the same access to Home Assistant that the dashboard has.
It reads the states of the entities in its config and asks Home Assistant to open an
entity's dialog when you tap a reading. It makes no network request and stores nothing.

Problems worth reporting include: text from a config or an entity reaching the page as
markup or as CSS, the card loading anything from outside Home Assistant, and a flaw in
this repository's build or release setup.

## Reporting a problem

Please don't open a public issue. Report it privately instead:
[open a security advisory](https://github.com/markmalek/instrument-gauge-card/security/advisories/new).

You'll get a reply within a week. Fixes go out as a new release, and the advisory is
published once people can update.

## Supported versions

Only the latest release gets fixes.

## How releases are made

The file the Marketplace installs is built by this repository's release workflow from
the tagged commit and attached to the release by that workflow. No file built on a
maintainer's computer is uploaded.
