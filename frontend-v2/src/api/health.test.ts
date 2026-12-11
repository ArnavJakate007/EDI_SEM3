import { describe, expect, it } from "vitest";
import { HEALTH_TIMING as T, HealthMonitor, type HealthClock } from "./health";

/** A clock the test advances by hand, and a backend whose next answers the test chooses. */
function rig() {
  let now = 0, nextId = 1, hidden = false, up = true, probes = 0;
  let timers: Array<{ id: number; at: number; fn: () => void }> = [];
  let held: Array<(ok: boolean) => void> | null = null;
  const clock: HealthClock = {
    now: () => now,
    set: (fn, ms) => { const id = nextId++; timers.push({ id, at: now + ms, fn }); return id; },
    clear: (id) => { timers = timers.filter((t) => t.id !== id); },
    hidden: () => hidden,
  };
  const monitor = new HealthMonitor(() => {
    probes++;
    return held ? new Promise((resolve) => held!.push(resolve)) : Promise.resolve(up);
  }, clock);
  const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      await flush();
      const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter((t) => t !== due);
      now = due.at;
      due.fn();
    }
    now = end;
    await flush();
  };
  return {
    monitor, advance, flush,
    probes: () => probes,
    pending: () => timers.length,
    set up(v: boolean) { up = v; },
    set hidden(v: boolean) { hidden = v; },
    hold: () => { held = []; },
    release: async (ok: boolean) => { const h = held!; held = null; h.forEach((r) => r(ok)); await flush(); },
  };
}

describe("backend health", () => {
  it("ignores one failed check", async () => {
    const r = rig(); r.monitor.subscribe(() => {});
    r.up = false;
    await r.advance(T.every);
    expect(r.probes()).toBe(1);
    expect(r.monitor.down).toBe(false);
    r.up = true;
    await r.advance(T.confirmAfter);
    expect(r.monitor.down).toBe(false);
  });

  it("reports down only after the confirming check also fails", async () => {
    const r = rig(); let changes = 0; r.monitor.subscribe(() => changes++);
    r.up = false;
    await r.advance(T.every + T.confirmAfter - 1);
    expect(r.monitor.down).toBe(false);
    await r.advance(1);
    expect(r.probes()).toBe(2);
    expect(r.monitor.down).toBe(true);
    expect(changes).toBe(1);
  });

  it("does not count two separate failures as consecutive when a success came between", async () => {
    const r = rig(); r.monitor.subscribe(() => {});
    r.up = false; await r.advance(T.every);
    r.up = true; await r.advance(T.confirmAfter);
    r.up = false; await r.advance(T.every);
    expect(r.monitor.down).toBe(false);
  });

  it("restores on one successful check", async () => {
    const r = rig(); r.monitor.subscribe(() => {});
    r.up = false; await r.advance(T.every + T.confirmAfter);
    expect(r.monitor.down).toBe(true);
    r.up = true; await r.advance(T.whileDown);
    expect(r.monitor.down).toBe(false);
  });

  it("keeps the request rate bounded", async () => {
    const r = rig(); r.monitor.subscribe(() => {}); r.monitor.subscribe(() => {});
    await r.advance(60_000);
    expect(r.probes()).toBe(60_000 / T.every);
  });

  it("never has two checks in flight, and a burst of failed loads cannot count as two failures", async () => {
    const r = rig(); r.monitor.subscribe(() => {});
    r.hold();
    for (let i = 0; i < 20; i++) r.monitor.nudge();
    expect(r.probes()).toBe(1);
    await r.release(false);
    r.up = false;
    for (let i = 0; i < 20; i++) r.monitor.nudge(); // the confirming check is already scheduled
    await r.flush();
    expect(r.probes()).toBe(1);
    expect(r.monitor.down).toBe(false);
    await r.advance(T.confirmAfter);
    expect(r.probes()).toBe(2);
    expect(r.monitor.down).toBe(true);
  });

  it("a failed load brings the next check forward, but never closer than the minimum gap", async () => {
    const r = rig(); r.monitor.subscribe(() => {});
    await r.advance(T.every);
    r.monitor.nudge();
    expect(r.probes()).toBe(1);
    await r.advance(T.minGap);
    expect(r.probes()).toBe(2);
  });

  it("confirm() answers true at once for a backend that answers", async () => {
    const r = rig();
    await expect(r.monitor.confirm()).resolves.toBe(true);
    expect(r.probes()).toBe(1);
    expect(r.pending()).toBe(0); // nothing keeps running with nobody listening
  });

  it("confirm() waits for the second check before saying unreachable", async () => {
    const r = rig(); r.up = false;
    let answer: boolean | undefined;
    void r.monitor.confirm().then((ok) => { answer = ok; });
    await r.advance(T.confirmAfter - 1);
    expect(answer).toBeUndefined();
    await r.advance(1);
    expect(answer).toBe(false);
    expect(r.probes()).toBe(2);
  });

  it("confirm() forgives a single miss", async () => {
    const r = rig(); r.up = false;
    const answer = r.monitor.confirm();
    await r.flush();
    r.up = true;
    await r.advance(T.confirmAfter);
    await expect(answer).resolves.toBe(true);
    expect(r.monitor.down).toBe(false);
  });

  it("does not check a hidden tab", async () => {
    const r = rig(); r.monitor.subscribe(() => {});
    r.hidden = true;
    await r.advance(60_000);
    expect(r.probes()).toBe(0);
    r.hidden = false;
    await r.advance(T.every);
    expect(r.probes()).toBe(1);
  });

  it("forgets an unconfirmed miss once nothing is listening", async () => {
    const r = rig(); const stop = r.monitor.subscribe(() => {});
    r.up = false; await r.advance(T.every);
    stop();
    r.monitor.subscribe(() => {});
    await r.advance(T.every);
    expect(r.monitor.down).toBe(false);
    await r.advance(T.confirmAfter);
    expect(r.monitor.down).toBe(true);
  });

  it("stops when nothing is listening", async () => {
    const r = rig(); const stop = r.monitor.subscribe(() => {});
    stop();
    await r.advance(60_000);
    expect(r.probes()).toBe(0);
  });
});
