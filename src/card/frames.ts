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

const other = (slot: "a" | "b") => (slot === "a" ? "b" : "a");

/**
 * The frames once `src` is the picture wanted. The first picture goes to the front.
 * After that a new one takes the slot behind and waits there; the picture behind comes
 * to the front when it is the one wanted and has loaded. Returns the same object when
 * nothing changes.
 */
export function wantFrame(frames: Frames | undefined, src: string): Frames {
  if (!frames) return { a: src, front: "a", ready: false };
  const back = other(frames.front);
  if (frames[frames.front] === src) return frames;
  if (frames[back] === src) {
    // Both have loaded now: the one that leaves the front is ready to come back.
    return frames.ready ? { ...frames, front: back, ready: true } : frames;
  }
  return { ...frames, [back]: src, ready: false };
}

/** The frames once the picture at `src` has loaded: the one behind is then ready. */
export function frameLoaded(frames: Frames, src: string): Frames {
  const back = other(frames.front);
  return frames[back] === src && !frames.ready ? { ...frames, ready: true } : frames;
}

/**
 * The frames once the picture at `src` has failed to load. The one behind is let go.
 * When the front one fails, a loaded picture behind it takes its place; with none,
 * nothing is held.
 */
export function frameFailed(frames: Frames, src: string): Frames | undefined {
  const back = other(frames.front);
  if (frames[back] === src)
    return { [frames.front]: frames[frames.front], front: frames.front, ready: false };
  if (frames[frames.front] !== src) return frames;
  return frames.ready && frames[back]
    ? { [back]: frames[back], front: back, ready: false }
    : undefined;
}
