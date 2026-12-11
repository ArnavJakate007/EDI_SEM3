// Is the backend, as a whole, answering? Decided only by /api/health, never by a single frame or run request.
//
//   - One failed check changes nothing. A second one, `confirmAfter` later, marks the backend as not responding.
//   - One successful check restores it: an answer is proof, a missing answer is not.
//   - Only one check is ever in flight, and a hidden tab is not checked.

export const HEALTH_TIMING = {
  every: 10_000,       // between checks while all is well
  whileDown: 5_000,    // between checks while not responding
  confirmAfter: 2_000, // between a first failure and the check that confirms it
  minGap: 1_500,       // soonest a failed load can bring the next check forward
  failuresToDown: 2,
};

export type HealthClock = {
  now: () => number;
  set: (fn: () => void, ms: number) => unknown;
  clear: (id: unknown) => void;
  hidden: () => boolean;
};

const browserClock: HealthClock = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  hidden: () => typeof document !== "undefined" && document.hidden,
};

export class HealthMonitor {
  down = false;
  private failures = 0;
  private probing = false;
  private lastAt = -Infinity;
  private timer: unknown = null;
  private due = Infinity;
  private listeners = new Set<() => void>();
  private waiters: Array<(ok: boolean) => void> = [];

  constructor(private probe: () => Promise<boolean>, private clock: HealthClock = browserClock) {}

  /** Checks run only while something is listening. Returns the way to stop listening. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1 && !this.probing) this.schedule(this.interval());
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0 || this.waiters.length > 0) return;
      this.cancel();
      // A single miss that was never confirmed is forgotten: a failure much later is not "consecutive" with it.
      if (!this.down) this.failures = 0;
    };
  }

  /** A load failed: look sooner than the next scheduled check, without piling checks up. */
  nudge(): void {
    if (this.probing) return;
    if (this.failures > 0 && !this.down) return; // the confirming check is already on its way
    const wait = this.lastAt + HEALTH_TIMING.minGap - this.clock.now();
    if (wait <= 0) this.run();
    else if (this.clock.now() + wait < this.due) this.schedule(wait);
  }

  /** Resolves true as soon as the backend answers, false once it is confirmed not to. */
  confirm(): Promise<boolean> {
    return new Promise((resolve) => {
      this.waiters.push(resolve);
      const confirming = this.failures > 0 && !this.down && this.timer !== null;
      if (!this.probing && !confirming) this.run();
    });
  }

  private run(): void {
    this.cancel();
    this.probing = true;
    this.lastAt = this.clock.now();
    this.probe().catch(() => false).then((ok) => this.settle(ok));
  }

  private settle(ok: boolean): void {
    this.probing = false;
    this.failures = ok ? 0 : this.failures + 1;
    const down = ok ? false : this.down || this.failures >= HEALTH_TIMING.failuresToDown;
    const changed = down !== this.down;
    this.down = down;
    if (ok || down) this.waiters.splice(0).forEach((resolve) => resolve(ok));
    if (this.listeners.size > 0 || this.waiters.length > 0) this.schedule(this.interval());
    if (changed) this.listeners.forEach((l) => l());
  }

  private interval(): number {
    if (this.down) return HEALTH_TIMING.whileDown;
    return this.failures > 0 ? HEALTH_TIMING.confirmAfter : HEALTH_TIMING.every;
  }

  private schedule(ms: number): void {
    this.cancel();
    this.due = this.clock.now() + ms;
    this.timer = this.clock.set(() => {
      this.timer = null;
      this.due = Infinity;
      // Nobody is looking at a hidden tab; ask again later rather than adding traffic.
      if (this.clock.hidden() && this.waiters.length === 0) this.schedule(this.interval());
      else this.run();
    }, ms);
  }

  private cancel(): void {
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = null;
    this.due = Infinity;
  }
}
