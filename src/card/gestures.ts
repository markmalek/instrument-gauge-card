// Tap, hold and double tap, told apart as Home Assistant's own cards do: a press held
// for half a second is a hold, and when a double tap does something, a tap waits a
// quarter of a second for a second one on the same part before it counts as a tap.

import type { Gesture } from "./config";

/** How long a press lasts before it is a hold, in milliseconds. */
export const HOLD_MS = 500;
/** How long a tap waits for a second one, in milliseconds. */
export const DOUBLE_MS = 250;
/** How far a press may move, in pixels, and still become a hold. */
const SLOP = 10;

/** Which gestures do something, read at each press: the config can change between. */
export interface Wanted {
  hold: boolean;
  double: boolean;
}

/** The timers, so the tests can run the clock. */
export interface Clock {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

const REAL_CLOCK: Clock = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

/** Acts on a gesture; true when it did something. */
export type Emit = (gesture: Gesture, target: EventTarget | null) => boolean;

/** A tap waiting to see whether a second one follows on the same part. */
interface Waiting {
  timer: unknown;
  target: EventTarget | null;
  key: unknown;
}

export class Gestures {
  readonly #wanted: () => Wanted;
  readonly #emit: Emit;
  readonly #clock: Clock;
  #holdTimer: unknown;
  #waiting?: Waiting;
  /** Where the press began, while it may still become a hold. */
  #start?: [number, number];
  /** The press became a hold that did something, so the click that ends it is no tap. */
  #held = false;

  constructor(wanted: () => Wanted, emit: Emit, clock: Clock = REAL_CLOCK) {
    this.#wanted = wanted;
    this.#emit = emit;
    this.#clock = clock;
  }

  /** A finger or the main button went down. */
  down(x: number, y: number, target: EventTarget | null) {
    this.#held = false;
    this.#endHold();
    if (!this.#wanted().hold) return;
    this.#start = [x, y];
    this.#holdTimer = this.#clock.set(() => {
      this.#holdTimer = undefined;
      this.#start = undefined;
      // A hold with nothing to act on, such as more-info away from any reading, leaves
      // the press to end as a tap.
      this.#held = this.#emit("hold", target);
    }, HOLD_MS);
  }

  /** The press moved: far enough, and it is a scroll or a drag, not a hold. */
  move(x: number, y: number) {
    if (!this.#start) return;
    if (Math.hypot(x - this.#start[0], y - this.#start[1]) > SLOP) this.#endHold();
  }

  /** The press ended or was taken over by the browser. */
  up() {
    this.#endHold();
  }

  /**
   * A click: a tap, the second half of a double tap, or the end of a hold. `key` names
   * the part clicked, so that two clicks on different nodes of one reading are a double
   * tap and clicks on two readings are two taps.
   */
  click(target: EventTarget | null, key: unknown = target) {
    if (this.#held) {
      this.#held = false;
      return;
    }
    if (!this.#wanted().double) {
      this.#emit("tap", target);
      return;
    }
    const waiting = this.#waiting;
    if (waiting) {
      this.#clock.clear(waiting.timer);
      this.#waiting = undefined;
      if (waiting.key === key) {
        // A double tap with nothing to act on, such as more-info away from any reading,
        // is the tap its first click would have been.
        if (!this.#emit("double_tap", target)) this.#emit("tap", waiting.target);
        return;
      }
      // Another part: the first tap does not wait for a second one any longer.
      this.#emit("tap", waiting.target);
    }
    const timer = this.#clock.set(() => {
      this.#waiting = undefined;
      this.#emit("tap", target);
    }, DOUBLE_MS);
    this.#waiting = { timer, target, key };
  }

  /** Forget a press in progress: the card left the page, or its config changed. */
  stop() {
    this.#endHold();
    if (this.#waiting) this.#clock.clear(this.#waiting.timer);
    this.#waiting = undefined;
    this.#held = false;
  }

  #endHold() {
    if (this.#holdTimer !== undefined) this.#clock.clear(this.#holdTimer);
    this.#holdTimer = undefined;
    this.#start = undefined;
  }
}
