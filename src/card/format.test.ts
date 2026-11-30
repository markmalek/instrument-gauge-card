import assert from "node:assert/strict";
import { test } from "node:test";
import {
  esc,
  formatDate,
  formatNumber,
  formatSigned,
  formatTick,
  humanize,
  isPictureAddress,
  isPlainColor,
  PLACEHOLDER_PAGES,
  readingOf,
} from "./format";

test("numbers keep the digits that matter", () => {
  assert.equal(formatNumber(3047), "3,047");
  assert.equal(formatNumber(44.68), "44.7");
  assert.equal(formatNumber(33), "33");
  assert.equal(formatNumber(5.95), "5.95");
  assert.equal(formatNumber(8), "8");
  assert.equal(formatNumber(8, 1), "8.0");
  assert.equal(formatNumber(0, 2), "0.00");
  assert.equal(formatNumber(-0.1, 2), "−0.10");
});

test("a difference carries its sign", () => {
  assert.equal(formatSigned(372), "+372");
  assert.equal(formatSigned(-0.3), "−0.3");
  assert.equal(formatSigned(0), "0");
});

test("only numbers are readings", () => {
  assert.equal(readingOf("5.95"), 5.95);
  assert.equal(readingOf(7), 7);
  for (const s of ["unavailable", "unknown", "", " ", undefined, null, "on"]) {
    assert.equal(readingOf(s), null);
  }
});

test("raw states read as words, and text is escaped", () => {
  assert.equal(humanize("CELL_TEMP_SCALEBACK"), "Cell temp scaleback");
  assert.equal(humanize("on"), "On");
  assert.equal(esc(`<b a="1">&'`), "&lt;b a=&quot;1&quot;&gt;&amp;&#39;");
});

test("a scale's numbers drop trailing zeros but keep the digits asked for", () => {
  assert.equal(formatTick(0.001, 3), "0.001");
  assert.equal(formatTick(0.01, 3), "0.01");
  assert.equal(formatTick(2500, 0), "2,500");
  assert.equal(formatTick(-0.3, 2, undefined, true), "−0.3");
  assert.equal(formatTick(1, 2, undefined, true), "+1");
  assert.equal(formatTick(0, 2, undefined, true), "0");
  assert.equal(formatTick(7.2), "7.2");
});

test("a language tag the browser rejects falls back to the default language", () => {
  for (const tag of ["en_US", "test", ""]) {
    assert.match(formatNumber(3047, undefined, tag), /^3.?047$/, tag);
    assert.match(formatTick(2500, undefined, tag), /^2.?500$/, tag);
    assert.match(formatSigned(372, undefined, tag), /^\+372$/, tag);
  }
});

// The date tests run in a zone that is not UTC, as a reader's browser is. In UTC (as
// on CI) code that mixed up a wall clock and a moment would give the same answers.
process.env.TZ = "America/Los_Angeles";

// Some runtimes put a narrow no-break space before AM.
const plain = (text: string | null) => text?.replace(/\s/g, " ");

test("a date and time as Home Assistant writes them read as that wall clock", () => {
  // An input_datetime: local time, no offset. The reader's time zone must not move it.
  assert.equal(formatDate("2026-11-12 09:21:37", "date", "en-US"), "Nov 12, 2026");
  assert.equal(
    plain(formatDate("2026-11-12 09:21:37", "datetime", "en-US")),
    "Nov 12, 2026, 9:21 AM",
  );
  assert.equal(formatDate("2026-11-12 23:59:59", "date", "en-US"), "Nov 12, 2026");
  assert.equal(formatDate("2026-01-01 00:00:00", "date", "en-US"), "Jan 1, 2026");
});

test("a wall clock the reader's own zone skips is still shown as written", () => {
  // 02:30 on March 8 does not exist in Los Angeles: the clocks jump from 2 to 3.
  assert.equal(
    plain(formatDate("2026-03-08 02:30:00", "datetime", "en-US")),
    "Mar 8, 2026, 2:30 AM",
  );
});

test("a date alone shows no time, whichever format is asked for", () => {
  assert.equal(formatDate("2026-11-12", "date", "en-US"), "Nov 12, 2026");
  assert.equal(formatDate("2026-11-12", "datetime", "en-US"), "Nov 12, 2026");
});

test("a moment with an offset is shown in the reader's own time zone", () => {
  // A timestamp sensor: the same moment whatever offset it is written with. 14:21 UTC
  // is 06:21 in Los Angeles, and 03:00 UTC is still the day before there.
  const expected = "Nov 12, 2026, 6:21 AM";
  assert.equal(plain(formatDate("2026-11-12T14:21:37+00:00", "datetime", "en-US")), expected);
  assert.equal(plain(formatDate("2026-11-12T09:21:37.7416-05:00", "datetime", "en-US")), expected);
  assert.equal(plain(formatDate("2026-11-12T14:21:37Z", "datetime", "en-US")), expected);
  assert.equal(formatDate("2026-11-12T03:00:00Z", "date", "en-US"), "Nov 11, 2026");
});

test("the date follows the reader's language, and a bad language tag does not stop it", () => {
  assert.equal(formatDate("2026-11-12 09:21:37", "date", "de-DE"), "12. Nov. 2026");
  assert.equal(typeof formatDate("2026-11-12 09:21:37", "date", "en_US"), "string");
});

test("what is not a date is not formatted", () => {
  for (const raw of [
    "unavailable",
    "unknown",
    "",
    "on",
    "3047",
    "8.0",
    "2026",
    "2026-13-40",
    "2026-02-30",
    "2026-11-12 25:00:00",
    "09:21:37",
    "November 12",
    "2026-11-12Tnoon",
    "2026-02-30T14:21:37+00:00",
  ]) {
    assert.equal(formatDate(raw, "date", "en-US"), null, raw);
  }
});

test("a plain color is a name, a hex value, a function or a theme variable", () => {
  for (const color of ["teal", "#2dd4bf", "rgb(45, 212, 191)", "hsl(172 66% 50%)", "var(--x)"]) {
    assert.equal(isPlainColor(color), true, color);
  }
  for (const color of ["red; color: blue", 'red"', "url(x)", "URL (x)", "a:b", "<b>", ""]) {
    assert.equal(isPlainColor(color), false, color);
  }
});

test("a picture address is a path or an https address, and nothing else", () => {
  for (const ok of [
    "/local/p.jpg",
    "assets/p.png",
    "../p.webp",
    "https://example.com/p.jpg",
    "/api/image_proxy/image.x?token=a:b",
  ]) {
    assert.equal(isPictureAddress(ok), true, ok);
  }
  for (const bad of [
    "",
    "javascript:alert(1)",
    "http://x.test/p.png",
    "data:image/png;base64,AAAA",
    "JaVaScRiPt:x",
    "file:///etc/passwd",
    // Another site without a scheme: it would load over http on an http page.
    "//x.test/p.png",
    // A browser drops these characters, and what is left has a scheme.
    "java\tscript:alert(1)",
    "ht\ntp://x.test/p.png",
    "\u0001javascript:alert(1)",
    // A browser reads a backslash as a slash, so each of these is `//x.test` again.
    "/\\x.test/p.png",
    "\\\\x.test/p.png",
    "\\/x.test/p.png",
    " //x.test/p.png",
    "/\t/x.test/p.png",
    // A scheme and nothing a browser can load.
    "https://",
    // A scheme that leans on the page's own: a path on an http page, nothing on https.
    "http:",
    "http:?x",
    // https without its two slashes: another site on an http page, a path on an https one.
    "https:example.com/p.jpg",
    "https:/example.com/p.jpg",
    "https:p.png",
    "HTTPS:example.com/p.jpg",
    // Not written as https://, though a browser would read it so.
    "https:\\\\example.com/p.jpg",
    "ht\ttps://example.com/p.jpg",
  ]) {
    assert.equal(isPictureAddress(bad), false, bad);
  }
});

test("an accepted picture address follows whatever site the dashboard is on, or is https", () => {
  // Whatever the check lets through, a browser must load from the page's own site or
  // over https, on any dashboard: here two, served over plain http from different hosts.
  // An address that names a site of its own goes to that site from both, so it cannot
  // follow either, including when the site it names is one the check itself uses.
  const dashboards = ["http://ha.test:8123/lovelace/0", "http://home.example:8123/plants/indoor"];
  const named = PLACEHOLDER_PAGES.flatMap((page) => {
    const { host } = new URL(page);
    return [
      `//${host}/p.png`,
      `/\\${host}/p.png`,
      `\\\\${host}/p.png`,
      `//${host.toUpperCase()}:80/p.png`,
      `//user@${host}/p.png`,
    ];
  });
  assert.ok(named.length >= 10, "the check reads an address against more than one page");
  for (const address of [
    "/local/p.jpg",
    "assets/p.png",
    "../p.webp",
    "local\\p.png",
    "/local/my plant.jpg",
    "/api/image_proxy/image.x?token=a:b",
    "https://example.com/p.jpg",
    "HTTPS://example.com/p.jpg",
    "https:example.com/p.jpg",
    "/\\x.test/p.png",
    "\\\\x.test/p.png",
    "//x.test/p.png",
    "//page.invalid/p.png",
    "http://x.test/p.png",
    "http:x.test/p.png",
    "x.test:80/p.png",
    ...named,
  ]) {
    if (!isPictureAddress(address)) continue;
    for (const dashboard of dashboards) {
      const loaded = new URL(address, dashboard);
      assert.ok(
        loaded.origin === new URL(dashboard).origin || loaded.protocol === "https:",
        `${address} would load ${loaded.href} on ${dashboard}`,
      );
    }
  }
  // An address that names any site without https is refused outright.
  for (const address of [...named, "//page.invalid/p.png"]) {
    assert.equal(isPictureAddress(address), false, address);
  }
  // The ordinary ones are still accepted.
  for (const ok of [
    "/local/p.jpg",
    "assets/p.png",
    "/local/my plant.jpg",
    "HTTPS://example.com/p.jpg",
  ]) {
    assert.equal(isPictureAddress(ok), true, ok);
  }
});

test("an accepted picture address means one thing however the dashboard is reached", () => {
  // The same dashboard over http and over https. An address must not be a picture on
  // another site from one and a path on the dashboard from the other.
  const reached = ["http://home.example:8123/plants/0", "https://home.example/plants/0"];
  const where = (address: string) =>
    reached.map((page) => {
      const loaded = new URL(address, page);
      return loaded.origin === new URL(page).origin ? "own site" : loaded.href;
    });
  for (const address of [
    "/local/p.jpg",
    "assets/p.png",
    "https://example.com/p.jpg",
    " https://example.com/p.jpg ",
    "HTTPS://EXAMPLE.com/p.jpg",
    "https:example.com/p.jpg",
    "https:/example.com/p.jpg",
    "https:p.png",
    "https:",
  ]) {
    if (!isPictureAddress(address)) continue;
    const [overHttp, overHttps] = where(address);
    assert.equal(overHttp, overHttps, address);
  }
  for (const ok of [
    "https://example.com/p.jpg",
    " https://example.com/p.jpg ",
    "HTTPS://EXAMPLE.com/p.jpg",
  ]) {
    assert.equal(isPictureAddress(ok), true, ok);
  }
});

test("no address built from awkward pieces gets past the check to another site", () => {
  // Every address of up to four of these pieces. Whatever is accepted must, on each of
  // these dashboards, load from the dashboard's own site or over https.
  const pieces = [
    "/",
    "\\",
    "//",
    ":",
    "@",
    "\t",
    "\n",
    " ",
    "..",
    "?",
    "#",
    "http",
    "https",
    "javascript",
    "x.test",
    "p.png",
    ...PLACEHOLDER_PAGES.map((page) => new URL(page).host),
  ];
  const dashboards = [
    "http://ha.test:8123/lovelace/0",
    "https://home.example/plants/indoor",
    `http://${new URL(PLACEHOLDER_PAGES[0]).host}:8123/x`,
  ];
  const origins = dashboards.map((dashboard) => new URL(dashboard).origin);
  let accepted = 0;
  const check = (address: string) => {
    if (!isPictureAddress(address)) return;
    accepted++;
    dashboards.forEach((dashboard, i) => {
      // An accepted address is one a browser can read on any dashboard.
      if (!URL.canParse(address, dashboard)) {
        assert.fail(`${JSON.stringify(address)} cannot be read on ${dashboard}`);
      }
      const loaded = new URL(address, dashboard);
      if (loaded.origin !== origins[i] && loaded.protocol !== "https:") {
        assert.fail(`${JSON.stringify(address)} would load ${loaded.href} on ${dashboard}`);
      }
    });
    // And it means one thing everywhere: a path on each dashboard's own site, or the
    // very same https address from all of them.
    const loads = dashboards.map((dashboard) => new URL(address, dashboard));
    const path = loads.every((loaded, i) => loaded.origin === origins[i]);
    const same = loads.every((loaded) => loaded.href === loads[0].href);
    if (!path && !same) {
      assert.fail(`${JSON.stringify(address)} loads ${loads.map((l) => l.href).join(" or ")}`);
    }
  };
  const build = (address: string, depth: number) => {
    if (address) check(address);
    if (depth === 4) return;
    for (const piece of pieces) build(address + piece, depth + 1);
  };
  build("", 0);
  // The search is not empty: plenty of ordinary paths are among them.
  assert.ok(accepted > 1000, `${accepted} addresses were accepted`);
});
