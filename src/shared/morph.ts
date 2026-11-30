// Redrawing in place: make an element's children match some HTML by changing the
// nodes that are there, not by throwing them away and building them again.
//
// The card writes its HTML as text. Writing that text into the page with innerHTML
// replaces every node on every redraw, and that has a cost beyond speed: a node that
// held the keyboard is gone, a list forgets how far it was scrolled, and Safari, which
// keeps the page still by watching one node, moves the page by the card's height when
// the card is emptied and filled again. Nodes that stay give none of that a cause.
//
// Children are matched in order. Each node wanted takes the next node there is of the
// same kind, which is kept while its attributes and children are made to match. A node
// that was passed over is taken out, and a wanted node with none to take is put in.
// So a part that joins or leaves in the middle does not disturb the ones after it.
//
// A caller can name attributes that say which part a node is, such as its class or the
// action a button performs. A node is then kept only for the same part: a button that
// would become another button is replaced, so a press that began on one never ends on
// the other.

const isElement = (node: Node): node is Element => node.nodeType === 1;

function sameKind(a: Node, b: Node, parts: readonly string[]): boolean {
  if (a.nodeType !== b.nodeType) return false;
  // Text is text and a comment is a comment; only what they say can differ.
  if (!isElement(a) || !isElement(b)) return true;
  return (
    a.tagName === b.tagName &&
    a.namespaceURI === b.namespaceURI &&
    parts.every((name) => a.getAttribute(name) === b.getAttribute(name))
  );
}

function morphAttributes(from: Element, to: Element) {
  for (const name of from.getAttributeNames()) {
    if (!to.hasAttribute(name)) from.removeAttribute(name);
  }
  for (const name of to.getAttributeNames()) {
    const value = to.getAttribute(name) ?? "";
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
}

function morphChildren(from: Node, to: Node, parts: readonly string[]) {
  const old = [...from.childNodes];
  // The first node there is that no wanted node has taken yet.
  let at = 0;
  for (const node of [...to.childNodes]) {
    let found = at;
    while (found < old.length && !sameKind(old[found], node, parts)) found++;
    if (found === old.length) {
      from.insertBefore(node, old[at] ?? null);
      continue;
    }
    for (; at < found; at++) from.removeChild(old[at]);
    const have = old[at++];
    if (isElement(have) && isElement(node)) {
      morphAttributes(have, node);
      morphChildren(have, node, parts);
    } else if (have.nodeValue !== node.nodeValue) {
      have.nodeValue = node.nodeValue;
    }
  }
  for (; at < old.length; at++) from.removeChild(old[at]);
}

/**
 * Make `target`'s children what `html` says, keeping every node that can be kept.
 * `parts` names the attributes that say which part a node is.
 */
export function morphInto(target: Element, html: string, parts: readonly string[] = []): void {
  const template = target.ownerDocument.createElement("template");
  template.innerHTML = html;
  morphChildren(target, template.content, parts);
}
