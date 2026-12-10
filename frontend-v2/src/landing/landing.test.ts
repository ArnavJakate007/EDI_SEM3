import { describe, expect, it } from "vitest";
import { CAVEATS, clearsZero, EXPERIMENTS, METHOD_POINTS, OUTCOMES, seedsClearing } from "./evidenceData";
import { canvasOpacity, clamp, gapPhase, progress, scrollState, smoothstep, stickyProgress } from "./math";
import { cloudAlpha, noise3, spherePoint } from "./noise";

describe("scroll mapping", () => {
  it("clamps and interpolates", () => {
    expect(clamp(-1)).toBe(0); expect(clamp(2)).toBe(1);
    expect(progress(50, 0, 100)).toBe(0.5);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 9);
    expect(progress(5, 10, 10)).toBe(0);
  });
  it("hero progress runs 0→1 over about a viewport and a tenth; the finale only wakes near the end", () => {
    const vh = 900, total = 9000;
    expect(scrollState(0, vh, total)).toEqual({ hero: 0, end: 0 });
    expect(scrollState(vh * 1.1, vh, total).hero).toBe(1);
    expect(scrollState(vh * 4, vh, total).end).toBe(0);
    expect(scrollState(total - vh, vh, total).end).toBe(1);
  });
  it("the 3D layer is visible in the hero, gone through the middle, and back for the finale", () => {
    expect(canvasOpacity({ hero: 0, end: 0 })).toBe(1);
    expect(canvasOpacity({ hero: 1, end: 0 })).toBe(0);
    expect(canvasOpacity({ hero: 1, end: 1 })).toBe(1);
    const mid = canvasOpacity({ hero: 0.7, end: 0 });
    expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(1);
  });
  it("a sticky section reports 0 at its top and 1 when its last screen is reached", () => {
    expect(stickyProgress(0, 3000, 900)).toBe(0);
    expect(stickyProgress(-1050, 3000, 900)).toBe(0.5);
    expect(stickyProgress(-2100, 3000, 900)).toBe(1);
    expect(stickyProgress(500, 3000, 900)).toBe(0);
    expect(stickyProgress(-9999, 3000, 900)).toBe(1);
  });
  it("the observation-gap story has four ordered phases", () => {
    expect([0, 0.21, 0.22, 0.49, 0.5, 0.73, 0.74, 1].map(gapPhase)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
});

describe("procedural clouds", () => {
  it("noise is deterministic and bounded", () => {
    expect(noise3(1.3, 2.7, 0.4)).toBe(noise3(1.3, 2.7, 0.4));
    for (let i = 0; i < 200; i++) { const v = noise3(i * 0.37, i * 0.11, i * 0.53); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
  it("the sphere parametrisation matches three.js (unit length, +x at longitude 0)", () => {
    const [x, y, z] = spherePoint(0.5, 0.5);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
    expect(x).toBeCloseTo(1, 6); expect(z).toBeCloseTo(0, 6);
    expect(spherePoint(0.3, 1)[1]).toBeCloseTo(1, 9);   // v = 1 is the north pole (the top row of the image)
    expect(spherePoint(0.3, 0)[1]).toBeCloseTo(-1, 9);
  });
  it("opacity stays in 0..1 and the texture has no longitude seam", () => {
    let seam = 0, covered = 0, n = 0;
    for (let j = 1; j < 40; j++) {
      const v = j / 40;
      seam = Math.max(seam, Math.abs(cloudAlpha(0, v) - cloudAlpha(1, v)));
      for (let i = 0; i < 80; i++) { const a = cloudAlpha(i / 80, v); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(1); n++; if (a > 0.3) covered++; }
    }
    expect(seam).toBeLessThan(1e-6);
    expect(covered / n).toBeGreaterThan(0.12);   // some cloud
    expect(covered / n).toBeLessThan(0.75);      // and visible sea and land
  });
});

describe("evidence data", () => {
  it("margins sit inside their own intervals", () => {
    for (const e of EXPERIMENTS) for (const s of e.seeds) { expect(s.lo).toBeLessThanOrEqual(s.margin); expect(s.margin).toBeLessThanOrEqual(s.hi); }
  });
  it("verdicts follow the pre-registered rule: clear of zero in at least 2 of 3 seeds", () => {
    for (const e of EXPERIMENTS) expect(e.verdict === "accepted").toBe(seedsClearing(e) >= 2);
    expect(Object.fromEntries(EXPERIMENTS.map((e) => [e.id, seedsClearing(e)]))).toEqual({ h1prime: 3, h1insat: 3, h1test: 1 });
  });
  it("the rejected 10-minute result is shown, with its negative margin", () => {
    const t = EXPERIMENTS.find((e) => e.id === "h1test")!;
    expect(t.verdict).toBe("rejected");
    expect(t.seeds.some((s) => s.margin < 0)).toBe(true);
    expect(t.seeds.filter((s) => !clearsZero(s)).length).toBe(2);
  });
  it("the weak calibration result is never presented as settled", () => {
    const c = OUTCOMES.find((o) => /uncertainty/i.test(o.claim))!;
    expect(c.tone).toBe("note");
    expect(c.result).toMatch(/not pre-registered/i);
    expect(c.result).toMatch(/replication/i);
  });
  it("states its limits, and that demo data is separate", () => {
    expect(CAVEATS.join(" ")).toMatch(/indicative/);
    expect(CAVEATS.join(" ")).toMatch(/demo data/i);
    expect(METHOD_POINTS.length).toBeGreaterThanOrEqual(5);
  });

  // Tie every quoted figure to the project's own result files, when the repo's docs/ sits beside frontend-v2.
  // (import.meta.glob yields an empty set when it does not, and the tests below then skip.)
  const raw = import.meta.glob("../../../docs/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
  const docText = (path: string) => raw[`../../../${path}`];
  const have = Object.keys(raw).length > 0;
  const fmt = (v: number) => `${v >= 0 ? "+" : "-"}${Math.abs(v).toFixed(3)}`;
  it.skipIf(!have)("every per-seed margin and interval appears verbatim in its source file", () => {
    for (const e of EXPERIMENTS) {
      const text = docText(e.source);
      expect(text, e.source).toBeTruthy();
      for (const s of e.seeds) expect(text, `${e.id} seed ${s.seed}`).toContain(`${fmt(s.margin)} [${fmt(s.lo)}, ${fmt(s.hi)}]`);
    }
  });
  it.skipIf(!have)("every outcome's source files exist", () => {
    for (const o of OUTCOMES) for (const f of o.source.split(",").map((x) => x.trim())) expect(docText(f), f).toBeTruthy();
  });
  it.skipIf(!have)("quoted outcome figures appear in their sources", () => {
    expect(docText("docs/h1prime-result.md")).toContain("+1.05 dB");
    expect(docText("docs/insat-multiseed-result.md")).toContain("+0.397");
    expect(docText("docs/evaluation-audit.md")).toMatch(/scored 60 triplets[\s\S]*seen in TRAINING\s*:\s*53/);
  });
});
