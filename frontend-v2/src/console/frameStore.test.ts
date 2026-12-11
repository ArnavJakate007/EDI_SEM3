import { describe, expect, it } from "vitest";
import { FrameStore } from "./frameStore";

/** Loads that finish only when the test says so. */
function deferred() {
  const open = new Map<string, { ok: (v: string) => void; fail: (m: string) => void }>();
  const started: string[] = [];
  const want = (key: string) => ({
    key,
    load: () => new Promise<string>((resolve, reject) => {
      started.push(key);
      open.set(key, { ok: resolve, fail: (m) => reject(new Error(m)) });
    }),
  });
  const finish = async (key: string, error?: string) => {
    const p = open.get(key)!;
    open.delete(key);
    if (error) p.fail(error); else p.ok(`value of ${key}`);
    await new Promise((r) => setTimeout(r, 0));
  };
  return { want, finish, started, open };
}

describe("FrameStore keeps every result with the frame that asked for it", () => {
  it("a late answer never becomes the current frame's value", async () => {
    const d = deferred();
    const s = new FrameStore<string>(() => {});
    s.request(d.want("a"));
    s.request(d.want("b"));
    await d.finish("a");
    expect(s.peek("b")).toBeUndefined();
    expect(s.peek("a")).toBe("value of a");
    await d.finish("b");
    expect(s.peek("b")).toBe("value of b");
  });

  it("fetches the next frame only after the current one has arrived", async () => {
    const d = deferred();
    const s = new FrameStore<string>(() => {});
    s.request(d.want("a"), d.want("b"));
    expect(d.started).toEqual(["a"]);
    await d.finish("a");
    expect(d.started).toEqual(["a", "b"]);
  });

  it("bounds concurrent loads and skips frames that were scrubbed past", async () => {
    const d = deferred();
    const s = new FrameStore<string>(() => {}, { maxInFlight: 2 });
    for (const k of ["1", "2", "3", "4", "5", "6"]) s.request(d.want(k));
    expect(d.started).toEqual(["1", "2"]);
    await d.finish("1");
    expect(d.started).toEqual(["1", "2", "6"]); // 3, 4 and 5 were never requested
    expect(d.open.size).toBeLessThanOrEqual(2);
  });

  it("reports a failure for its own frame and retries on demand", async () => {
    const d = deferred();
    let changes = 0;
    const s = new FrameStore<string>(() => { changes++; });
    s.request(d.want("a"));
    await d.finish("a", "boom");
    expect(s.error("a")).toBe("boom");
    expect(s.peek("a")).toBeUndefined();
    expect(d.started).toEqual(["a"]); // no automatic retry loop
    s.retry("a");
    expect(s.error("a")).toBeUndefined();
    expect(d.started).toEqual(["a", "a"]);
    await d.finish("a");
    expect(s.peek("a")).toBe("value of a");
    expect(changes).toBeGreaterThan(0);
  });

  it("returning to a failed frame tries it again", async () => {
    const d = deferred();
    const s = new FrameStore<string>(() => {});
    s.request(d.want("a"));
    await d.finish("a", "boom");
    s.request(d.want("b"));
    await d.finish("b");
    s.request(d.want("a"));
    expect(d.started).toEqual(["a", "b", "a"]);
  });

  it("never shows an old failure for a frame it has not been asked to try again", async () => {
    const d = deferred();
    const s = new FrameStore<string>(() => {});
    s.request(d.want("a"), d.want("b"));
    await d.finish("a");
    await d.finish("b", "boom");
    expect(s.error("b")).toBe("boom");
    s.request(d.want("a"));                    // playback stops: nothing is wanted ahead
    expect(s.error("b")).toBeUndefined();      // so a view moving to b says "loading", not "failed"
    s.request(d.want("b"));
    expect(s.error("b")).toBeUndefined();
    expect(d.started).toEqual(["a", "b", "b"]);
  });

  it("wanting a failed frame ahead again retries it", async () => {
    const d = deferred();
    const s = new FrameStore<string>(() => {});
    s.request(d.want("a"), d.want("b"));
    await d.finish("a");
    await d.finish("b", "boom");
    s.request(d.want("a"));
    s.request(d.want("a"), d.want("b"));       // play pressed again
    expect(d.started).toEqual(["a", "b", "b"]);
    await d.finish("b");
    expect(s.peek("b")).toBe("value of b");
  });

  it("keeps the current and next frame however many frames have gone by", async () => {
    const d = deferred();
    const s = new FrameStore<string>(() => {}, { keep: 3 });
    for (let i = 0; i < 49; i++) {
      s.request(d.want(`${i}`), d.want(`${i + 1}`));
      if (d.open.has(`${i}`)) await d.finish(`${i}`);
      await d.finish(`${i + 1}`);
      expect(s.peek(`${i}`)).toBe(`value of ${i}`);
      expect(s.peek(`${i + 1}`)).toBe(`value of ${i + 1}`);
    }
    expect(s.peek("0")).toBeUndefined(); // old frames are let go
    expect(d.started.length).toBe(50);   // each frame fetched once: the next one was always ready
  });
});

describe("reloading one part of a result", () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const ready = async () => {
    const d = deferred();
    let changes = 0;
    const s = new FrameStore<string>(() => changes++);
    s.request(d.want("a"));
    await d.finish("a");
    return { d, s, changes: () => changes };
  };

  it("keeps the held value on screen until the part arrives, then applies it", async () => {
    const { s } = await ready();
    let done!: (apply: (v: string) => string) => void;
    s.patch("a", "x", () => new Promise((resolve) => { done = resolve; }));
    expect(s.patching("a", "x")).toBe(true);
    expect(s.peek("a")).toBe("value of a");
    done((v) => `${v} +x`);
    await tick();
    expect(s.peek("a")).toBe("value of a +x");
    expect(s.patching("a", "x")).toBe(false);
  });

  it("applies two parts without one undoing the other, and loads each only once at a time", async () => {
    const { s } = await ready();
    const waiting: Array<() => void> = [];
    const part = (name: string) => () => new Promise<(v: string) => string>((resolve) => waiting.push(() => resolve((v) => `${v} +${name}`)));
    s.patch("a", "x", part("x"));
    s.patch("a", "x", part("x"));
    s.patch("a", "y", part("y"));
    expect(waiting).toHaveLength(2);
    waiting[1](); waiting[0]();
    await tick();
    expect(s.peek("a")).toBe("value of a +y +x");
  });

  it("leaves the value alone when the reload fails, and does nothing for a result it does not hold", async () => {
    const { s } = await ready();
    s.patch("a", "x", () => Promise.reject(new Error("no")));
    await tick();
    expect(s.peek("a")).toBe("value of a");
    expect(s.patching("a", "x")).toBe(false);
    let asked = false;
    s.patch("zzz", "x", () => { asked = true; return Promise.reject(new Error("no")); });
    expect(asked).toBe(false);
  });
});
