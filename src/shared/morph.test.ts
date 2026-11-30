import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { morphInto } from "./morph";

const { document } = new JSDOM("<!doctype html><body></body>").window;

const box = (html: string) => {
  const el = document.createElement("div");
  el.innerHTML = html;
  return el;
};

test("what did not change stays the same node", () => {
  const el = box('<ul><li class="a">One</li><li class="b">Two</li></ul>');
  const [one, two] = el.querySelectorAll("li");
  morphInto(el, '<ul><li class="a">One</li><li class="b" data-on>Two!</li></ul>');
  assert.equal(el.querySelectorAll("li")[0], one);
  assert.equal(el.querySelectorAll("li")[1], two);
  assert.equal(el.innerHTML, '<ul><li class="a">One</li><li class="b" data-on="">Two!</li></ul>');
});

test("attributes are added, changed and taken away", () => {
  const el = box('<button data-set aria-pressed="false" style="width: 10%">x</button>');
  const button = el.firstElementChild;
  morphInto(el, '<button aria-pressed="true" style="width: 40%" data-level="ok">x</button>');
  assert.equal(el.firstElementChild, button);
  assert.equal(
    el.innerHTML,
    '<button aria-pressed="true" style="width: 40%" data-level="ok">x</button>',
  );
});

test("children are added at the end and taken from the end", () => {
  const el = box("<p>a</p>");
  const first = el.firstElementChild;
  morphInto(el, "<p>a</p><p>b</p><p>c</p>");
  assert.equal(el.innerHTML, "<p>a</p><p>b</p><p>c</p>");
  assert.equal(el.firstElementChild, first);
  morphInto(el, "<p>z</p>");
  assert.equal(el.innerHTML, "<p>z</p>");
  assert.equal(el.firstElementChild, first);
  morphInto(el, "");
  assert.equal(el.innerHTML, "");
});

test("a node of another kind is replaced, and the ones after it are still matched", () => {
  const el = box("<p>a</p><span>b</span><em>c</em>");
  const em = el.querySelector("em");
  morphInto(el, "<p>a</p><div>b</div><em>d</em>");
  assert.equal(el.innerHTML, "<p>a</p><div>b</div><em>d</em>");
  assert.equal(el.querySelector("em"), em);
  morphInto(el, "text<em>d</em>");
  assert.equal(el.innerHTML, "text<em>d</em>");
});

test("a node is kept only for the same part, when the caller names what tells parts apart", () => {
  const html = (act: string, pressed: boolean) =>
    `<div><button data-act="${act}" aria-pressed="${pressed}">x</button></div>`;
  const el = box(html("heat", true));
  const button = el.querySelector("button");
  // The same action in another state: the button stays and is changed.
  morphInto(el, html("heat", false), ["data-act"]);
  assert.equal(el.querySelector("button"), button);
  assert.equal(button?.getAttribute("aria-pressed"), "false");
  // Another action where it stood: a new button, so the old one never performs it.
  morphInto(el, html("off", false), ["data-act"]);
  assert.notEqual(el.querySelector("button"), button);
  assert.equal(button?.getAttribute("data-act"), "heat");
  assert.equal(el.innerHTML, html("off", false));
  // A part that appears or goes is not the node that stood there either.
  const plain = el.querySelector("button");
  morphInto(el, "<div><button>x</button></div>", ["data-act"]);
  assert.notEqual(el.querySelector("button"), plain);
  // With nothing named, a node of the same kind is always kept.
  const kept = el.querySelector("button");
  morphInto(el, html("heat", true));
  assert.equal(el.querySelector("button"), kept);
});

test("a part that joins or leaves in the middle leaves the ones after it as they were", () => {
  const head = '<div class="head">Mug</div>';
  const chart = '<div class="chart"><svg viewBox="0 0 9 9"><path d="M1 1"></path></svg></div>';
  const row = '<div class="row"><button data-act="heat">Heat</button></div>';
  const el = box(head + row);
  const button = el.querySelector("button");
  const parts = ["class", "data-act"];
  morphInto(el, head + chart + row, parts);
  assert.equal(el.innerHTML, head + chart + row);
  assert.equal(el.querySelector("button"), button, "the button stayed when the chart joined");
  morphInto(el, head + row, parts);
  assert.equal(el.innerHTML, head + row);
  assert.equal(el.querySelector("button"), button, "and when the chart left");
  // Parts in another order come out right, whichever nodes are kept.
  morphInto(el, row + chart + head, parts);
  assert.equal(el.innerHTML, row + chart + head);
  morphInto(el, `text${head}`, parts);
  assert.equal(el.innerHTML, `text${head}`);
});

test("text and comments are kept and changed where they are", () => {
  const el = box("one<!-- a note --><b>x</b>");
  const [text, note, bold] = [...el.childNodes];
  morphInto(el, "two<!-- another note --><b>y</b>");
  assert.equal(el.innerHTML, "two<!-- another note --><b>y</b>");
  const kept = [text, note, bold];
  assert.equal(el.childNodes.length, kept.length);
  assert.ok(
    [...el.childNodes].every((node, i) => node === kept[i]),
    "each is the node it was",
  );
  // A comment is not text: one does not become the other.
  morphInto(el, "<!-- only a note -->");
  assert.equal(el.innerHTML, "<!-- only a note -->");
  assert.equal(el.firstChild, note);
});

test("a drawing keeps its kind of element", () => {
  const el = box('<svg viewBox="0 0 24 24"><path d="M1 1"></path></svg>');
  morphInto(el, '<svg viewBox="0 0 24 24"><path d="M2 2"></path><path d="M3 3"></path></svg>');
  const paths = el.querySelectorAll("path");
  assert.equal(paths.length, 2);
  assert.equal(paths[1].namespaceURI, "http://www.w3.org/2000/svg");
  assert.equal(paths[0].getAttribute("d"), "M2 2");
});
