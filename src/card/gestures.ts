// Tap, hold and double tap, told apart as Home Assistant's own cards do: a press held
// for half a second is a hold, and when a double tap does something, a tap waits a
// quarter of a second for a second one before it counts as a tap.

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

export class Gestures {
  readonly #wanted: () => Wanted;
  readonly #emit: (gesture: Gesture, target: EventTarget | null) => void;
  readonly #clock: Clock;
  #holdTimer: unknown;
  #tapTimer: unknown;
  /** Where the press began, while it may still become a hold. */
  #start?: [number, number];
  /** The press became a hold, so the click that ends it is not a tap. */
  #held = false;

  constructor(
    wanted: () => Wanted,
    emit: (gesture: Gesture, target: EventTarget | null) => void,
    clock: Clock = REAL_CLOCK,
  ) {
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
      this.#held = true;
      this.#emit("hold", target);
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

  /** A click: a tap, the second half of a double tap, or the end of a hold. */
  click(target: EventTarget | null) {
    if (this.#held) {
      this.#held = false;
      return;
    }
    if (!this.#wanted().double) {
      this.#emit("tap", target);
      return;
    }
    if (this.#tapTimer !== undefined) {
      this.#clock.clear(this.#tapTimer);
      this.#tapTimer = undefined;
      this.#emit("double_tap", target);
      return;
    }
    this.#tapTimer = this.#clock.set(() => {
      this.#tapTimer = undefined;
      this.#emit("tap", target);
    }, DOUBLE_MS);
  }

  /** Forget a press in progress: the card left the page. */
  stop() {
    this.#endHold();
    if (this.#tapTimer !== undefined) this.#clock.clear(this.#tapTimer);
    this.#tapTimer = undefined;
    this.#held = false;
  }

  #endHold() {
    if (this.#holdTimer !== undefined) this.#clock.clear(this.#holdTimer);
    this.#holdTimer = undefined;
    this.#start = undefined;
  }
}
