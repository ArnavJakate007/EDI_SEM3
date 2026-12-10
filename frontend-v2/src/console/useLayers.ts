import { useEffect, useRef, useState } from "react";
import type { RunSource, Pic } from "../api/source";
import type { FieldKind } from "../api/types";
import { colorize, type Mapper } from "../domain/colormap";
import type { Mode } from "../domain/availability";
import { absolute, difference, type Field } from "../domain/field";
import type { Role } from "../ui/icons";

export type Layer = { id: string; label: string; role: Role; pic: Pic };
export type ScaleSpec = { mapper: Mapper; lo: number; hi: number; unit: string; title: string };
export type Fields = Partial<Record<FieldKind, Field | null>>;
export type ErrorOpts = { pred: "model" | "baseline"; signed: boolean };

export type LayerState = {
  status: "loading" | "ready" | "error";
  layers: Layer[];
  fields: Fields;
  /** Fields readable under the cursor for layers that are not plain brightness temperature. */
  readable: Record<string, Field>;
  scale: ScaleSpec;
  message?: string;
};

export const IR_SCALE: ScaleSpec = { mapper: "ir", lo: 180, hi: 310, unit: "K", title: "Brightness T" };
const EMPTY: LayerState = { status: "loading", layers: [], fields: {}, readable: {}, scale: IR_SCALE };

function toPic(f: Field, mapper: Mapper, scale = 1): Pic {
  let data = f.data;
  if (scale !== 1) { data = new Float32Array(f.data.length); for (let i = 0; i < data.length; i++) data[i] = f.data[i] * scale; }
  const c = document.createElement("canvas");
  c.width = f.width; c.height = f.height;
  c.getContext("2d")!.putImageData(new ImageData(colorize(data, mapper) as Uint8ClampedArray<ArrayBuffer>, f.width, f.height), 0, 0);
  return { source: c, width: f.width, height: f.height };
}

export const SIGMA_MAX_K = 6;

/**
 * Everything the stage draws for one frame in one mode. Keeps the previous result on screen while
 * the next loads (no flash), and ignores results that arrive after the user has moved on.
 */
export function useLayers(
  source: RunSource | null, runId: string | null, index: number, synthetic: boolean, mode: Mode, err: ErrorOpts,
): LayerState & { busy: boolean } {
  const [state, setState] = useState<LayerState>(EMPTY);
  const [busy, setBusy] = useState(true);
  const token = useRef(0);

  useEffect(() => {
    if (!source || !runId) return;
    const mine = ++token.current;
    setBusy(true);
    (async () => {
      try {
        const own: Role = synthetic ? "model" : "observed";
        const ownLabel = synthetic ? source.modelName : "Observation";
        const modelPic = await source.picture(runId, index, "model");
        const modelField = source.field(runId, index, "model").catch(() => null);
        let next: LayerState;

        if (mode === "compare" || mode === "error") {
          const [truth, base, model] = await Promise.all([
            source.field(runId, index, "truth"), source.field(runId, index, "farneback"), modelField,
          ]);
          const fields: Fields = { model, truth, farneback: base };
          if (mode === "compare") {
            const [truthPic, basePic] = await Promise.all([source.picture(runId, index, "truth"), source.picture(runId, index, "farneback")]);
            next = { status: "ready", fields, readable: {}, scale: IR_SCALE, layers: [
              { id: "truth", label: "Held-out truth", role: "truth", pic: truthPic },
              { id: "model", label: ownLabel, role: own, pic: modelPic },
              { id: "baseline", label: source.baselineName, role: "baseline", pic: basePic },
            ] };
          } else {
            const pred = err.pred === "model" ? model : base;
            if (!pred || !truth) throw new Error("error view needs the model and truth fields");
            const diff = difference(pred, truth);
            const f = err.signed ? diff : absolute(diff);
            const label = `${err.signed ? "Signed" : "Absolute"} error · ${err.pred === "model" ? source.modelName : source.baselineName}`;
            next = {
              status: "ready", fields, readable: { error: f },
              scale: err.signed ? { mapper: "signed", lo: -10, hi: 10, unit: "K", title: "Δ vs truth" } : { mapper: "abs", lo: 0, hi: 10, unit: "K", title: "|Δ| vs truth" },
              layers: [{ id: "error", label, role: "error", pic: toPic(f, err.signed ? "signed" : "abs") }],
            };
          }
        } else if (mode === "sigma") {
          const [v, model] = await Promise.all([source.field(runId, index, "variance"), modelField]);
          if (!v) throw new Error("this frame has no variance field");
          const sigma: Field = { width: v.width, height: v.height, data: v.data.map((x) => Math.sqrt(x)) };
          next = {
            status: "ready", fields: { model, variance: v }, readable: { sigma },
            scale: { mapper: "abs", lo: 0, hi: SIGMA_MAX_K, unit: "K", title: "Predicted σ" },
            layers: [{ id: "sigma", label: source.kind === "demo" ? "Demo stand-in σ" : "Predicted σ", role: "sigma", pic: toPic(sigma, "abs", 10 / SIGMA_MAX_K) }],
          };
        } else {
          next = { status: "ready", fields: { model: await modelField }, readable: {}, scale: IR_SCALE, layers: [{ id: "model", label: ownLabel, role: own, pic: modelPic }] };
        }
        if (token.current === mine) { setState(next); setBusy(false); }
      } catch (e) {
        if (token.current === mine) { setState((s) => ({ ...s, status: "error", message: e instanceof Error ? e.message : String(e) })); setBusy(false); }
      }
    })();
  }, [source, runId, index, synthetic, mode, err.pred, err.signed]);

  return { ...state, busy };
}
