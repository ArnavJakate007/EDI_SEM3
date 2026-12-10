// Illustrative frames for the landing page, drawn from the generated DEMO scene (domain/demoScene.ts).
// They are not satellite data and not SatTSR output; every place they appear says so. The "reconstructed"
// frame is the demo's naive stand-in (a cross-fade), exactly as in the Console and Research views.

import { colorize } from "../domain/colormap";
import { crossFade, DEMO_BBOX, DEMO_H, DEMO_W, SCENE_A, sceneAt } from "../domain/demoScene";
import { blockMatch, toVector } from "../domain/motion";
import type { WindVector } from "../api/types";

export type DemoFrames = {
  w: number; h: number;
  t0: HTMLCanvasElement; t1: HTMLCanvasElement;
  recon: HTMLCanvasElement; truth: HTMLCanvasElement; error: HTMLCanvasElement;
  /** The reconstruction at 1/4 and 1/2 resolution, for the coarse-to-fine illustration. */
  scale4: HTMLCanvasElement; scale2: HTMLCanvasElement;
  /** Block-matching displacement between t0 and t1 (demo stand-in for the flow step), in image pixels. */
  flow: Array<{ x: number; y: number; dx: number; dy: number }>;
  vectors: WindVector[];
};

const GAP_MIN = 30;

function paint(data: Float32Array, mapper: "ir" | "abs"): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = DEMO_W; c.height = DEMO_H;
  c.getContext("2d")!.putImageData(new ImageData(colorize(data, mapper) as Uint8ClampedArray<ArrayBuffer>, DEMO_W, DEMO_H), 0, 0);
  return c;
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

let cached: Promise<DemoFrames> | null = null;

/** Computed once, in slices, so the hero keeps animating while it works. */
export function demoFrames(): Promise<DemoFrames> {
  cached ??= (async () => {
    const a = sceneAt(0, SCENE_A); await tick();
    const b = sceneAt(GAP_MIN, SCENE_A); await tick();
    const truth = sceneAt(GAP_MIN / 2, SCENE_A); await tick();
    const recon = crossFade(a, b, 0.5);
    const err = new Float32Array(recon.length);
    for (let i = 0; i < err.length; i++) err[i] = Math.abs(recon[i] - truth[i]);
    await tick();
    const flow = blockMatch(a, b, DEMO_W, DEMO_H, 16, 18);
    const reconC = paint(recon, "ir");
    const down = (k: number) => {
      const c = document.createElement("canvas"); c.width = Math.round(DEMO_W / k); c.height = Math.round(DEMO_H / k);
      const g = c.getContext("2d")!; g.imageSmoothingEnabled = true; g.drawImage(reconC, 0, 0, c.width, c.height);
      return c;
    };
    return {
      w: DEMO_W, h: DEMO_H,
      t0: paint(a, "ir"), t1: paint(b, "ir"), recon: reconC, truth: paint(truth, "ir"), error: paint(err, "abs"),
      scale4: down(4), scale2: down(2),
      flow,
      vectors: flow.map((v) => toVector(v, DEMO_W, DEMO_H, DEMO_BBOX, GAP_MIN * 60)),
    };
  })();
  return cached;
}
