// Loads per-frame things (the picture of a frame, its metadata) so that what is shown can always be traced to the
// frame it belongs to. Every result is stored under the key of the frame that asked for it, so a late answer can
// never be mistaken for the current one.
//
// Concurrency is bounded: at most `maxInFlight` loads run at once, whatever the user does with the timeline.
// While they run, only the newest request is remembered; frames scrubbed past are never requested at all.

export type Want<V> = { key: string; load: () => Promise<V> };

export class FrameStore<V> {
  private ready = new Map<string, V>();
  private errors = new Map<string, string>();
  private inFlight = new Set<string>();
  private patches = new Set<string>();
  private current: Want<V> | null = null;
  private ahead: Want<V> | null = null;
  private readonly maxInFlight: number;
  private readonly keep: number;

  constructor(private onChange: () => void, opts: { maxInFlight?: number; keep?: number } = {}) {
    this.maxInFlight = opts.maxInFlight ?? 2;
    this.keep = opts.keep ?? 3;
  }

  /** Declare what is wanted now: the frame on screen and, optionally, one frame to have ready after it. */
  request(current: Want<V> | null, ahead: Want<V> | null = null): void {
    // Asking for something that was not wanted a moment ago is a new attempt, even if it failed before.
    if (current && current.key !== this.current?.key) this.errors.delete(current.key);
    if (ahead && ahead.key !== this.ahead?.key) this.errors.delete(ahead.key);
    this.current = current;
    this.ahead = ahead;
    this.pump();
  }

  /** Forget a failure and try again. */
  retry(key: string): void {
    if (!this.errors.delete(key)) return;
    this.pump();
    this.onChange();
  }

  /**
   * Reload one part of a result that is already here, keeping it on screen meanwhile. `load` resolves to the change
   * to apply, so two parts reloading at once cannot undo each other. One reload per part at a time.
   */
  patch(key: string, part: string, load: () => Promise<(value: V) => V>): void {
    const id = `${key}#${part}`;
    if (!this.ready.has(key) || this.patches.has(id)) return;
    this.patches.add(id);
    const done = () => { this.patches.delete(id); this.onChange(); };
    load().then(
      (apply) => { const value = this.ready.get(key); if (value !== undefined) this.ready.set(key, apply(value)); done(); },
      done, // the result already held stays as it is
    );
    this.onChange();
  }

  patching(key: string, part: string): boolean { return this.patches.has(`${key}#${part}`); }

  peek(key: string): V | undefined { return this.ready.get(key); }
  /** Only for what is wanted now: an old failure is never shown for a frame that is about to be tried again. */
  error(key: string): string | undefined {
    return key === this.current?.key || key === this.ahead?.key ? this.errors.get(key) : undefined;
  }

  private pump(): void {
    const c = this.current;
    if (!c) return;
    this.start(c);
    // The next frame is only fetched once this one is here, so it never competes with it.
    if (this.ahead && this.ready.has(c.key)) this.start(this.ahead);
  }

  private start(want: Want<V>): void {
    const { key } = want;
    if (this.ready.has(key) || this.errors.has(key) || this.inFlight.has(key) || this.inFlight.size >= this.maxInFlight) return;
    this.inFlight.add(key);
    let result: Promise<V>;
    try { result = want.load(); } catch (e) { result = Promise.reject(e); }
    result.then(
      (value) => { this.ready.set(key, value); this.trim(); this.settle(key); },
      (e: unknown) => { this.errors.set(key, e instanceof Error ? e.message : String(e)); this.settle(key); },
    );
  }

  private settle(key: string): void {
    this.inFlight.delete(key);
    this.pump();
    this.onChange();
  }

  /** Keep a handful of results; the current and next frame are never evicted. */
  private trim(): void {
    for (const key of this.ready.keys()) {
      if (this.ready.size <= this.keep) return;
      if (key !== this.current?.key && key !== this.ahead?.key) this.ready.delete(key);
    }
  }
}
