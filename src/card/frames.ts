// A card's picture changes with a fade: the new one loads behind the one that shows
// and comes to the front once it has loaded. So the card holds up to two pictures, in
// two slots that take turns at the front.

/** The pictures a card holds: one in front, and perhaps one behind it. */
export interface Frames {
  a?: string;
  b?: string;
  /** The slot that shows. */
  front: "a" | "b";
  /** Whether the picture behind has loaded, so it can come to the front at once. */
  ready: boolean;
}
