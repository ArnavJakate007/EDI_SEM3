import { classificationWindow, classifyStack } from "../domain/cloudClass";
import { colorize } from "../domain/colormap";
import { crossFade, DEMO_BBOX, DEMO_EPOCH_MS, DEMO_H, DEMO_W, SCENE_A, SCENE_B, SCENE_C, sceneAt, type SceneParams } from "../domain/demoScene";
import { coverage, errorStats, type Field } from "../domain/field";
import { blockSsim, DATA_RANGE_K, psnrFromMse, reliabilityBins } from "../domain/metrics";
import { blockMatch, toVector } from "../domain/motion";
import { aggregate, headToHead, VERDICT_METRICS, type Sample } from "../domain/report";
import { Cache, type MotionData, type Pic, type PicKind, type RunSource } from "./source";
import type { FieldKind, FrameMetadata, HeadToHead, Manifest, Metrics, Report, RunSummary, Validation } from "./types";

// A self-contained, clearly labelled stand-in for the backend. Same interface as the live
// client, so every Console and Research feature runs against it unchanged. Nothing here is SatTSR
// output: the "model" is a cross-fade of the bracketing observations and the "baseline" holds the
// previous observation. Every number derived from them is computed, never typed in.

type DemoRun = {
  id: string; params: SceneParams; holdout: boolean; nObs: number;
  /** Carries a stand-in σ (from predictor disagreement) so the uncertainty views can be exercised. */
  sigma: boolean; created: number;
};

const RUNS: DemoRun[] = [
  // `created` (minutes after the demo epoch): the run is written after its last observation.
  { id: "demo-holdout", params: SCENE_A, holdout: true, nObs: 8, sigma: false, created: 7 * 30 + 25 },
  { id: "demo-observation-only", params: SCENE_B, holdout: false, nObs: 8, sigma: false, created: 7 * 30 + 25 },
  { id: "demo-season", params: SCENE_C, holdout: true, nObs: 25, sigma: true, created: 24 * 30 + 25 },
];
const STEP_MIN = 30, FACTOR = 2, SENSOR = "DEMO";

type Layout = { timesMin: number[]; synthetic: boolean[] };
const layouts = new Map<number, Layout>();
function layoutFor(nObs: number): Layout {
  let l = layouts.get(nObs);
  if (!l) {
    const timesMin: number[] = [], synthetic: boolean[] = [];
    for (let k = 0; k < nObs; k++) {
      timesMin.push(k * STEP_MIN); synthetic.push(false);
      if (k < nObs - 1) { timesMin.push(k * STEP_MIN + STEP_MIN / 2); synthetic.push(true); }
    }
    l = { timesMin, synthetic };
    layouts.set(nObs, l);
  }
  return l;
}

const iso = (min: number) => new Date(DEMO_EPOCH_MS + min * 60000).toISOString();
const asField = (data: Float32Array): Field => ({ data, width: DEMO_W, height: DEMO_H });

function bracketIn(L: Layout, i: number): [number, number] {
  let l = i - 1; while (L.synthetic[l]) l--;
  let r = i + 1; while (L.synthetic[r]) r++;
  return [l, r];
}

const DEMO_METHOD_NOTE = "Demo provider: block matching on the generated scene (16 px tiles, ±18 px search). Not Farnebäck, and not a wind retrieval.";

export function demoSource(): RunSource {
  const scenes = new Cache<Float32Array>(160);
  const pics = new Cache<Pic>(64);
  const validations = new Map<string, Promise<Validation | null>>();
  const reports = new Map<string, Promise<Report | null>>();
  const find = (id: string) => {
    const r = RUNS.find((x) => x.id === id);
    if (!r) throw new Error(`no demo run ${id}`);
    return r;
  };
  const L = (r: DemoRun) => layoutFor(r.nObs);
  const truthScene = (r: DemoRun, i: number) => scenes.get(`${r.id}/truth/${i}`, async () => sceneAt(L(r).timesMin[i], r.params));
  const observed = (r: DemoRun, i: number) => truthScene(r, i); // an observed frame IS the scene at that time
  const modelData = async (r: DemoRun, i: number): Promise<Float32Array> => {
    const lay = L(r);
    if (!lay.synthetic[i]) return observed(r, i);
    const [l, rr] = bracketIn(lay, i);
    const t = (lay.timesMin[i] - lay.timesMin[l]) / (lay.timesMin[rr] - lay.timesMin[l]);
    return crossFade(await observed(r, l), await observed(r, rr), t);
  };
  const baselineData = async (r: DemoRun, i: number) => (L(r).synthetic[i] ? observed(r, bracketIn(L(r), i)[0]) : observed(r, i));
  /** Stand-in variance: σ = 0.6 K + 0.45 × |cross-fade − hold-last|. A heuristic, labelled as one everywhere. */
  const varianceData = async (r: DemoRun, i: number) => {
    const [m, b] = await Promise.all([modelData(r, i), baselineData(r, i)]);
    const out = new Float32Array(m.length);
    for (let k = 0; k < out.length; k++) { const s = 0.6 + 0.45 * Math.abs(m[k] - b[k]); out[k] = s * s; }
    return out;
  };

  const fieldFor = async (r: DemoRun, i: number, kind: FieldKind): Promise<Field | null> => {
    const syn = L(r).synthetic[i];
    if (kind === "variance") return r.sigma && syn ? asField(await varianceData(r, i)) : null; // never fabricate one for runs without
    if (kind === "model") return asField(await modelData(r, i));
    if (!r.holdout || !syn) return null;
    return asField(kind === "truth" ? await truthScene(r, i) : await baselineData(r, i));
  };

  const suite = (pred: Float32Array, truth: Float32Array): Metrics => {
    const e = errorStats(asField(pred), asField(truth));
    const mse = e.rmse * e.rmse;
    // FSIM needs phase congruency; the demo does not approximate it, so it is reported as missing.
    return { mse, mae: e.mae, rmse: e.rmse, psnr: psnrFromMse(mse, DATA_RANGE_K), ssim: blockSsim(pred, truth, DEMO_W, DEMO_H), fsim: null };
  };

  const validationFor = (r: DemoRun) => {
    let v = validations.get(r.id);
    if (!v) {
      v = (async () => {
        if (!r.holdout) return null;
        const lay = L(r);
        const frames: Validation["frames"] = [];
        const sig: number[] = [], err: number[] = [];
        for (let i = 0; i < lay.synthetic.length; i++) {
          if (!lay.synthetic[i]) continue;
          const [truth, model, base] = await Promise.all([truthScene(r, i), modelData(r, i), baselineData(r, i)]);
          frames.push({ index: i, t: 0.5, truth_timestamp: iso(lay.timesMin[i]), bracket: bracketIn(lay, i), model: suite(model, truth), farneback: suite(base, truth) });
          if (r.sigma) {
            const vv = await varianceData(r, i);
            for (let k = 0; k < truth.length; k += 7) { sig.push(Math.sqrt(vv[k])); err.push(model[k] - truth[k]); } // every 7th pixel keeps it quick
          }
          await new Promise((res) => setTimeout(res, 0)); // let the page paint between frames
        }
        return { factor: FACTOR, native_cadence_minutes: STEP_MIN, frames, ...(r.sigma ? { reliability: reliabilityBins(sig, err, 10) } : {}) };
      })();
      validations.set(r.id, v);
    }
    return v;
  };

  const metadataFor = async (r: DemoRun, i: number): Promise<FrameMetadata> => {
    const lay = L(r);
    const win = classificationWindow(lay.synthetic, i);
    // Classify from observed frames only, exactly as the backend does. Never from a synthetic one.
    const stack = await Promise.all(win.frames.map((k) => observed(r, k)));
    const own = await modelData(r, i);
    const cov = coverage(asField(own));
    return {
      run_id: r.id, sensor: SENSOR, index: i, timestamp: iso(lay.timesMin[i]), synthetic: lay.synthetic[i],
      bbox: DEMO_BBOX, coverage_pct: cov.pct, nan_count: cov.total - cov.valid, pixel_count: cov.total,
      cloud_class: stack.length >= 2 ? classifyStack(stack) : null,
      cloud_class_basis: win.basis, cloud_class_frames: win.frames, subsatellite_lon: null,
    };
  };

  /** A stand-in report.json for runs with holdout truth: the validation frames grouped by demo cloud class. */
  const reportFor = (r: DemoRun) => {
    let p = reports.get(r.id);
    if (!p) {
      p = (async () => {
        if (r.id !== "demo-season") return null; // the short demo runs keep the "no report" state visible
        const v = await validationFor(r);
        if (!v) return null;
        const samples: Sample[] = [];
        for (const f of v.frames) {
          const meta = await metadataFor(r, f.index);
          const category = meta.cloud_class ?? "clear";
          samples.push({ timestamp: f.truth_timestamp, category, method: "model", metrics: f.model });
          samples.push({ timestamp: f.truth_timestamp, category, method: "farneback", metrics: f.farneback });
        }
        const summary = aggregate(samples);
        const defs = {
          mse: { unit: "K^2", better: "lower" as const, definition: "Mean squared error over finite pixels." },
          mae: { unit: "K", better: "lower" as const, definition: "Mean absolute error over finite pixels." },
          rmse: { unit: "K", better: "lower" as const, definition: "sqrt(mse)." },
          psnr: { unit: "dB", better: "higher" as const, definition: "10*log10(data_range^2 / mse), data_range = 150 K." },
          ssim: { unit: "dimensionless", better: "higher" as const, definition: "Structural similarity (demo: 8×8 block windows)." },
          fsim: { unit: "dimensionless", better: "higher" as const, definition: "Feature similarity. Not computed by the demo provider." },
        };
        return {
          run_id: r.id, created_at: iso(r.created + 40), notes: "DEMO stand-in report, computed in the browser from the generated scene. Not SatTSR output.",
          metric_keys: Object.keys(defs), metric_definitions: defs,
          category_disclaimer: "Demo categories come from the same brightness-temperature thresholds the backend uses, applied to a generated scene.",
          summary, head_to_head: headToHead(summary, "psnr"),
          head_to_head_by_metric: Object.fromEntries(VERDICT_METRICS.map((m) => [m, headToHead(summary, m)])),
          samples,
        } satisfies Report;
      })();
      reports.set(r.id, p);
    }
    return p;
  };

  return {
    kind: "demo",
    banner: "DEMO · generated scene, not SatTSR output",
    modelName: "Demo interpolation (cross-fade)",
    baselineName: "Demo baseline (hold last)",
    runs: async (): Promise<RunSummary[]> =>
      RUNS.map((r) => ({
        run_id: r.id, sensor: SENSOR, created_at: iso(r.created), factor: FACTOR,
        n_original: r.nObs, n_synthetic: r.nObs - 1, input_cadence_minutes: STEP_MIN, output_cadence_minutes: STEP_MIN / FACTOR,
        has_report: r.id === "demo-season", has_validation: r.holdout, has_variance: r.sigma,
      })),
    manifest: async (id): Promise<Manifest> => {
      const r = find(id), lay = L(r);
      return {
        run_id: r.id, sensor: SENSOR, created_at: iso(r.created), input_cadence_minutes: STEP_MIN, output_cadence_minutes: STEP_MIN / FACTOR,
        factor: FACTOR, n_original: r.nObs, n_synthetic: r.nObs - 1, checkpoint: "none (demo)", model_version: "demo",
        frames: lay.timesMin.map((m, index) => ({ index, timestamp: iso(m), synthetic: lay.synthetic[index] })),
        holdout: r.holdout, has_variance: r.sigma,
      };
    },
    metadata: async (id, i) => metadataFor(find(id), i),
    picture: (id, i, kind: PicKind) =>
      pics.get(`${id}/${i}/${kind}`, async () => {
        const r = find(id);
        const f = await fieldFor(r, i, kind === "farneback" ? "farneback" : kind);
        if (!f) throw new Error(`demo run ${id} has no ${kind} for frame ${i}`);
        const c = document.createElement("canvas");
        c.width = f.width; c.height = f.height;
        c.getContext("2d")!.putImageData(new ImageData(colorize(f.data, "ir") as Uint8ClampedArray<ArrayBuffer>, f.width, f.height), 0, 0);
        return { source: c, width: f.width, height: f.height };
      }),
    field: (id, i, kind) => fieldFor(find(id), i, kind),
    validation: async (id) => validationFor(find(id)),
    report: async (id) => reportFor(find(id)),
    headToHead: async (id): Promise<HeadToHead | null> => {
      const rep = await reportFor(find(id));
      if (!rep?.head_to_head) return null;
      return { ...rep.head_to_head, by_metric: rep.head_to_head_by_metric };
    },
    motion: async (id, i): Promise<MotionData | null> => {
      const r = find(id), lay = L(r);
      if (!lay.synthetic[i]) return null; // like the backend: motion is compared for synthetic frames
      const [l, rr] = bracketIn(lay, i);
      const dtPair = (lay.timesMin[rr] - lay.timesMin[l]) * 60, dtMid = (lay.timesMin[i] - lay.timesMin[l]) * 60;
      const [a, b, mid] = await Promise.all([observed(r, l), observed(r, rr), modelData(r, i)]);
      // Search ±18 px: the demo scene moves ~13 px per 30 min, and a window smaller than that only finds wrong matches.
      const vec = (from: Float32Array, to: Float32Array, dt: number) => blockMatch(from, to, DEMO_W, DEMO_H, 16, 18).map((v) => toVector(v, DEMO_W, DEMO_H, DEMO_BBOX, dt));
      const sets: MotionData["sets"] = [
        { label: "observed", role: "observed", vectors: vec(a, b, dtPair) },
        { label: "model", role: "model", vectors: vec(a, mid, dtMid) },
      ];
      if (r.holdout) sets.push({ label: "truth", role: "truth", vectors: vec(a, await truthScene(r, i), dtMid) });
      return {
        method: "Block matching on the demo scene", bracket: [l, rr], dtSeconds: dtPair, sets,
        reference: null,
        notes: [DEMO_METHOD_NOTE, "No operational wind product is available to the demo, so nothing is scored against measured winds."],
      };
    },
    modelHealth: async () => null,
    ingest: async () => null,
    exports: async () => null,
    downloads: () => [],
  };
}
