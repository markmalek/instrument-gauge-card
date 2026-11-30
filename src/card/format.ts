// Numbers and words as the card writes them.

const MINUS = "−";

/** A state as a number. "unavailable", "unknown", blanks and words are not readings. */
export function readingOf(state: unknown): number | null {
  if (typeof state === "number") return Number.isFinite(state) ? state : null;
  if (typeof state !== "string" || state.trim() === "") return null;
  const n = Number(state);
  return Number.isFinite(n) ? n : null;
}

/**
 * A number format for the language, or for the browser's own when it rejects the tag
 * ("en_US" is not one): a bad tag must not stop the card from drawing.
 */
function numberFormat(locale: string | undefined, options: Intl.NumberFormatOptions) {
  try {
    return new Intl.NumberFormat(locale || undefined, options);
  } catch {
    return new Intl.NumberFormat(undefined, options);
  }
}

/** With no `decimals`: none from 100 up, one from 10 up, else two, trailing zeros dropped. */
function digitsFor(value: number, decimals: number | undefined): { min: number; max: number } {
  if (decimals !== undefined) return { min: decimals, max: decimals };
  const size = Math.abs(value);
  return { min: 0, max: size >= 100 ? 0 : size >= 10 ? 1 : 2 };
}

/** "3,047", "44.7", "8.0" with `decimals: 1`, and a real minus sign: "−0.10". */
export function formatNumber(value: number, decimals?: number, locale?: string): string {
  const { min, max } = digitsFor(value, decimals);
  // A value that rounds to zero is zero, not "−0.00".
  const shown = Number(value.toFixed(max)) === 0 ? 0 : value;
  const text = numberFormat(locale, {
    minimumFractionDigits: min,
    maximumFractionDigits: max,
  }).format(shown);
  return text.replace("-", MINUS);
}

/** A difference: "+372", "−0.3", and "0" for none. */
export function formatSigned(value: number, decimals?: number, locale?: string): string {
  const text = formatNumber(value, decimals, locale);
  return value > 0 && Number(value.toFixed(digitsFor(value, decimals).max)) !== 0
    ? `+${text}`
    : text;
}

/**
 * A number on a scale: a tick, an end or a target. Trailing zeros are dropped, so a
 * scale reads "−1, −0.3, +0.3, +1", but it keeps as many digits as the readings show,
 * so a sensor shown to three places does not get a target of "0 – 0".
 */
export function formatTick(
  value: number,
  decimals?: number,
  locale?: string,
  signed = false,
): string {
  const max = Math.max(digitsFor(value, undefined).max, decimals ?? 0);
  const rounded = Number(value.toFixed(max));
  const text = numberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: max,
  }).format(rounded === 0 ? 0 : value);
  return (signed && rounded > 0 ? `+${text}` : text).replace("-", MINUS);
}

/** How a row shows a date: the day, or the day and the time. */
export type DateFormat = "date" | "datetime";
export const DATE_FORMATS: DateFormat[] = ["date", "datetime"];

// A date, or a date and time, with no offset: the wall clock of the Home Assistant
// that wrote it, as an input_datetime or a date sensor gives it.
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;
// A moment with its offset, as a timestamp sensor gives it.
const MOMENT =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;

/**
 * The parts of a date as a moment in UTC, or null when they name no real day or time:
 * "2026-02-30" must not read as March 2. UTC has no skipped hours, so every wall clock
 * that exists anywhere has a moment here.
 */
function utcOf(parts: (string | undefined)[]): Date | null {
  const [y, mo, d, h, mi, s] = parts.map((part) => Number(part ?? 0));
  if (h > 23 || mi > 59 || s > 59) return null;
  const when = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  const real =
    when.getUTCFullYear() === y && when.getUTCMonth() === mo - 1 && when.getUTCDate() === d;
  return real ? when : null;
}

/** A date format for the language, or the browser's own when it rejects the tag. */
function dateFormat(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat(locale || undefined, options);
  } catch {
    return new Intl.DateTimeFormat(undefined, options);
  }
}

/**
 * A state that holds a date, in the reader's language: "Nov 18, 2026", and with
 * `datetime` "Nov 18, 2026, 9:21 AM". Null when the text is not a date, so the caller
 * shows it as it would any other state.
 *
 * A value with no offset keeps its wall clock: 09:21 in Home Assistant reads 09:21
 * wherever the reader is. A value with an offset is a moment, shown in the reader's
 * own time zone. A date with no time never gains one.
 */
export function formatDate(raw: string, format: DateFormat, locale?: string): string | null {
  const options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" };
  let when: Date | null;
  let timed = true;
  const wall = WALL_CLOCK.exec(raw);
  const moment = wall ? null : MOMENT.exec(raw);
  if (wall) {
    // The clock as written, read and shown in UTC, so no zone of the reader's moves it.
    when = utcOf(wall.slice(1));
    options.timeZone = "UTC";
    timed = wall[4] !== undefined;
  } else if (moment && utcOf(moment.slice(1))) {
    const ms = Date.parse(raw);
    when = Number.isFinite(ms) ? new Date(ms) : null;
  } else {
    return null;
  }
  if (!when) return null;
  if (timed && format === "datetime") {
    options.hour = "numeric";
    options.minute = "2-digit";
  }
  return dateFormat(locale, options).format(when);
}

/**
 * A raw state as words: "CELL_TEMP_SCALEBACK" is "Cell temp scaleback" and "on" is "On".
 * Text that is already a sentence, a date or a number is left alone.
 */
export function humanize(raw: string): string {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(raw)) return raw;
  const words = raw.replace(/_+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Whether a color from the YAML is a plain CSS color and nothing more: a name, a hex
 * value, a function such as rgb() or a theme variable such as var(--accent-color).
 * It is written into a style attribute, so nothing that could end the declaration or
 * fetch anything gets through.
 */
export function isPlainColor(color: string): boolean {
  return /^[#a-zA-Z0-9(),.%\s-]+$/.test(color) && !/url\s*\(/i.test(color);
}

/**
 * Pages that are nobody's: what an address with no scheme of its own is read against.
 *
 * More than one site, because an address may name a site (`//host/x`), and it then goes
 * to that site from any page. Read against one page, an address naming that very page's
 * site would look as if it had stayed put. No address can name them all, so one that
 * lands on each page's own site is one that follows whatever page it is on.
 *
 * Plain http, because there an address that leaves the site also leaves https. And one
 * over https, because an address may lean on the page's scheme: a bare `http:` is a
 * path on an http page and nothing at all on an https one, so it follows only some.
 */
export const PLACEHOLDER_PAGES = [
  "http://one.invalid/a/b/",
  "http://two.invalid/c/d/",
  "https://three.invalid/e/f/",
] as const;

const PLACEHOLDER_ORIGINS = PLACEHOLDER_PAGES.map((page) => new URL(page).origin);

/** An address as a browser reads it on a page; null when it cannot be read. */
function read(address: string, page: string): URL | null {
  try {
    return new URL(address, page);
  } catch {
    return null;
  }
}

/**
 * Whether text may be a picture's address: a path on the dashboard's own site, or an
 * address written with `https://`. Anything else is not: the card loads a picture from
 * nowhere a config did not plainly name.
 *
 * The address is read the way a browser reads it, not matched against a pattern. A
 * browser drops tabs and line breaks and takes a backslash for a slash, so `/\host/x`
 * and a tab inside `java script:` are not what they look like: only the browser's own
 * reading says where a picture would be fetched from.
 *
 * And it must mean one thing on every page. `https:host/x`, with no slashes, is another
 * site on an http page and a path on an https one: the same config would show two
 * different pictures, depending on how the dashboard was reached.
 */
export function isPictureAddress(text: string): boolean {
  const address = text.trim();
  if (address === "") return false;
  const loads: URL[] = [];
  for (const page of PLACEHOLDER_PAGES) {
    const loaded = read(text, page);
    // An address a browser cannot read on some page is no address.
    if (!loaded) return false;
    loads.push(loaded);
  }
  // A path: on every page it stays on that page's own site.
  if (loads.every((loaded, i) => loaded.origin === PLACEHOLDER_ORIGINS[i])) return true;
  // Or an https address, written as one, that is the very same address from every page.
  return (
    /^https:\/\//i.test(address) &&
    loads.every((loaded) => loaded.protocol === "https:" && loaded.href === loads[0].href)
  );
}

/** Text made safe to place in HTML, as content or inside a quoted attribute. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}
