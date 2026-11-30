// A card's picture changes with a fade: the new one loads behind the one that shows
// and comes to the front once it has loaded. So the card holds up to two pictures, in
// two slots that take turns at the front.
//
// Each slot knows whether its own picture has loaded. A picture comes to the front only
// when it has: the one in front may itself still be loading (the first picture a card
// shows goes straight there), and it must not come back over a loaded one before it has
// anything to show.

type Slot = "a" | "b";

/** The pictures a card holds: one in front, and perhaps one behind it. */
export interface Frames {
  a?: string;
  b?: string;
  /** The slot that shows. */
  front: Slot;
  /** Whether each slot's picture has loaded. */
  ready: Record<Slot, boolean>;
}

const other = (slot: Slot): Slot => (slot === "a" ? "b" : "a");

/**
 * The frames once `src` is the picture wanted. The first picture goes to the front.
 * After that a new one takes the slot behind and waits there; the picture behind comes
 * to the front when it is the one wanted and has loaded. Returns the same object when
 * nothing changes.
 */
export function wantFrame(frames: Frames | undefined, src: string): Frames {
  if (!frames) return { a: src, front: "a", ready: { a: false, b: false } };
  const back = other(frames.front);
  if (frames[frames.front] === src) return frames;
  if (frames[back] === src) return frames.ready[back] ? { ...frames, front: back } : frames;
  return { ...frames, [back]: src, ready: { ...frames.ready, [back]: false } };
}

/** The frames once the picture at `src` has loaded, in whichever slot holds it. */
export function frameLoaded(frames: Frames, src: string): Frames {
  const slot = (["a", "b"] as const).find((s) => frames[s] === src && !frames.ready[s]);
  return slot ? { ...frames, ready: { ...frames.ready, [slot]: true } } : frames;
}

/**
 * The frames once the picture at `src` has failed to load. The one behind is let go.
 * When the front one fails, a loaded picture behind it takes its place; with none,
 * nothing is held.
 */
export function frameFailed(frames: Frames, src: string): Frames | undefined {
  const front = frames.front;
  const back = other(front);
  const only = (slot: Slot): Frames => ({
    [slot]: frames[slot],
    front: slot,
    ready: { a: false, b: false, [slot]: frames.ready[slot] },
  });
  if (frames[back] === src) return only(front);
  if (frames[front] !== src) return frames;
  return frames[back] && frames.ready[back] ? only(back) : undefined;
}
