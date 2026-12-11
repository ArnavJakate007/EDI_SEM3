import { useEffect, useRef, useState } from "react";
import type { RunSource, Pic } from "../api/source";
import type { FieldKind } from "../api/types";
import { colorize, type Mapper } from "../domain/colormap";
import type { Mode } from "../domain/availability";
import { absolute, difference, type Field } from "../domain/field";
import type { Role } from "../ui/icons";
import { FrameStore, type Want } from "./frameStore";

/** `pic` is null for a comparison layer that could not be loaded; `error` says why anything about it is missing. */
export type Layer = { id: string; label: string; role: Role; pic: Pic | null; error?: string };
/** `symbol` heads the colour bar and `note` says what the colours mean, where they are not brightness temperature. */
export type ScaleSpec = { mapper: Mapper; lo: number; hi: number; unit: string; title: string; symbol?: string; note?: string };
export type Fields = Partial<Record<FieldKind, Field | null>>;
export type ErrorOpts = { pred: "model" | "baseline"; signed: boolean };

/** Everything the stage draws for one frame in one mode. */
export type FrameView = {
  layers: Layer[];
  fields: Fields;
  /** Fields readable under the cursor for layers that are not plain brightness temperature. */
  readable: Record<string, Field>;
  scale: ScaleSpec;
  /** Comparison layers whose picture or values could not be loaded, by layer id. Empty everywhere else. */
  failed: Record<string, string>;
};

/** A frame the Console wants on screen: which one, and the mode it can actually be shown in. */
export type Target = { index: number; synthetic: boolean; mode: Mode };

export const IR_SCALE: ScaleSpec = { mapper: "ir", lo: 180, hi: 310, unit: "K", title: "Brightness T" };

function toPic(f: Field, mapper: Mapper, scale = 1): Pic {
  let data = f.data;
  if (scale !== 1) { data = new Float32Array(f.data.length); for (let i = 0; i < data.length; i++) data[i] = f.data[i] * scale; }
  const c = document.createElement("canvas");
  c.width = f.width; c.height = f.height;
  c.getContext("2d")!.putImageData(new ImageData(colorize(data, mapper) as Uint8ClampedArray<ArrayBuffer>, f.width, f.height), 0, 0);
  return { source: c, width: f.width, height: f.height };
}

export const SIGMA_MAX_K = 6;

const PARTS = ["truth", "model", "baseline"] as const;
export type PartId = (typeof PARTS)[number];
const KIND = { truth: "truth", model: "model", baseline: "farneback" } as const;
export type Part = { id: PartId; pic: Pic | null; field: Field | null; error?: string };

/** One layer of the comparison: its picture and its values, whichever of the two can be had. Never rejects. */
async function loadPart(source: RunSource, runId: string, index: number, id: PartId): Promise<Part> {
  const [pic, field] = await Promise.allSettled([source.picture(runId, index, KIND[id]), source.field(runId, index, KIND[id])]);
  const bad = [pic, field].find((r): r is PromiseRejectedResult => r.status === "rejected");
  return {
    id,
    pic: pic.status === "fulfilled" ? pic.value : null,
    field: field.status === "fulfilled" ? field.value : null,
    error: bad ? (bad.reason instanceof Error ? bad.reason.message : String(bad.reason)) : undefined,
  };
}

/** The comparison with one layer's result put in, on first load or after a retry. The other layers are untouched. */
export function withPart(view: FrameView, part: Part): FrameView {
  const failed = { ...view.failed };
  delete failed[part.id];
  if (part.error) failed[part.id] = part.error;
  return {
    ...view, failed,
    fields: { ...view.fields, [KIND[part.id]]: part.field },
    layers: view.layers.map((l) => (l.id === part.id ? { ...l, pic: part.pic, error: part.error } : l)),
  };
}

async function buildView(source: RunSource, runId: string, { index, synthetic, mode }: Target, err: ErrorOpts): Promise<FrameView> {
  const own: Role = synthetic ? "model" : "observed";
  const ownLabel = synthetic ? source.modelName : "Observation";
  if (mode === "compare") {
    const parts = await Promise.all(PARTS.map((id) => loadPart(source, runId, index, id)));
    // With no picture at all there is nothing to preserve: that is a failed frame.
    if (parts.every((x) => !x.pic)) throw new Error(parts.find((x) => x.error)?.error ?? "no layer of this comparison could be loaded");
    const empty: FrameView = { fields: {}, readable: {}, scale: IR_SCALE, failed: {}, layers: [
      { id: "truth", label: "Held-out truth", role: "truth", pic: null },
      { id: "model", label: ownLabel, role: own, pic: null },
      { id: "baseline", label: source.baselineName, role: "baseline", pic: null },
    ] };
    return parts.reduce(withPart, empty);
  }

  const modelPicture = source.picture(runId, index, "model");
  const modelField = source.field(runId, index, "model").catch(() => null);

  if (mode === "error") {
    const [, truth, base, model] = await Promise.all([
      modelPicture, source.field(runId, index, "truth"), source.field(runId, index, "farneback"), modelField,
    ]);
    const fields: Fields = { model, truth, farneback: base };
    const pred = err.pred === "model" ? model : base;
    if (!pred || !truth) throw new Error("error view needs the model and truth fields");
    const diff = difference(pred, truth);
    const f = err.signed ? diff : absolute(diff);
    const label = `${err.signed ? "Signed" : "Absolute"} error · ${err.pred === "model" ? source.modelName : source.baselineName}`;
    return {
      fields, readable: { error: f }, failed: {},
      scale: err.signed
        ? { mapper: "signed", lo: -10, hi: 10, unit: "K", title: "Δ vs truth", symbol: "Δ", note: "Error: prediction minus held-out truth, ±10 K" }
        : { mapper: "abs", lo: 0, hi: 10, unit: "K", title: "|Δ| vs truth", symbol: "|Δ|", note: "Error: distance from held-out truth, 0–10 K" },
      layers: [{ id: "error", label, role: "error", pic: toPic(f, err.signed ? "signed" : "abs") }],
    };
  }
  if (mode === "sigma") {
    const [, v, model] = await Promise.all([modelPicture, source.field(runId, index, "variance"), modelField]);
    if (!v) throw new Error("this frame has no variance field");
    const sigma: Field = { width: v.width, height: v.height, data: v.data.map((x) => Math.sqrt(x)) };
    return {
      fields: { model, variance: v }, readable: { sigma }, failed: {},
      scale: { mapper: "abs", lo: 0, hi: SIGMA_MAX_K, unit: "K", title: "Predicted σ", symbol: "σ", note: `Predicted spread, 0–${SIGMA_MAX_K} K. Not a measured error` },
      layers: [{ id: "sigma", label: source.kind === "demo" ? "Demo stand-in σ" : "Predicted σ", role: "sigma", pic: toPic(sigma, "abs", 10 / SIGMA_MAX_K) }],
    };
  }
  const [modelPic, model] = await Promise.all([modelPicture, modelField]);
  return { fields: { model }, readable: {}, scale: IR_SCALE, failed: {}, layers: [{ id: "model", label: ownLabel, role: own, pic: modelPic }] };
}

/** Observe, Export and Motion all draw the plain frame, so switching between them loads nothing. */
const viewKind = (mode: Mode, err: ErrorOpts) =>
  mode === "compare" || mode === "sigma" ? mode : mode === "error" ? `error:${err.pred}:${err.signed}` : "plain";

/**
 * The picture for `now`, plus `next` fetched ahead of playback. While `now` is loading, the previous picture is
 * still returned (`fresh` is false and `shownIndex` says whose it is), but its numbers are withheld unless it is
 * the same frame. A picture is never carried across runs, and none is returned for a frame that failed.
 */
export function useLayers(source: RunSource | null, runId: string | null, now: Target | null, next: Target | null, err: ErrorOpts) {
  const [, setTick] = useState(0);
  const [store] = useState(() => new FrameStore<FrameView>(() => setTick((t) => t + 1), { maxInFlight: 2, keep: 3 }));
  const keyOf = (t: Target) => `${runId}|${t.index}|${viewKind(t.mode, err)}`;
  const usable = source !== null && runId !== null;
  const nowKey = usable && now ? keyOf(now) : null;
  const nextKey = usable && next ? keyOf(next) : null;

  /** Ask again for one comparison layer. The others stay on screen as they are. */
  const retryPart = (id: string) => {
    if (!source || !runId || !now || !nowKey) return;
    const part = id as PartId, index = now.index;
    store.patch(nowKey, part, () => loadPart(source, runId, index, part).then((result) => (view: FrameView) => withPart(view, result)));
  };

  const asked = useRef<{ now: string | null; next: string | null }>({ now: null, next: null });
  useEffect(() => {
    if (!source || !runId || !now) return;
    const want = (t: Target): Want<FrameView> => ({ key: keyOf(t), load: () => buildView(source, runId, t, err) });
    store.request(want(now), next ? want(next) : null);
    // Coming back to a comparison with a missing layer asks for it again, as coming back to a failed frame does.
    // (Not for the frame playback has only just loaded ahead.)
    const before = asked.current;
    asked.current = { now: nowKey, next: nextKey };
    if (nowKey && nowKey !== before.now && nowKey !== before.next) Object.keys(store.peek(nowKey)?.failed ?? {}).forEach(retryPart);
  }, [store, source, runId, nowKey, nextKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = useRef<{ runId: string; index: number; view: FrameView } | null>(null);
  const hit = nowKey ? store.peek(nowKey) : undefined;
  if (hit && runId && now) last.current = { runId, index: now.index, view: hit };
  const error = nowKey ? store.error(nowKey) : undefined;
  const shown = !error && last.current?.runId === runId ? last.current : null;
  const same = shown !== null && shown.index === now?.index;

  return {
    layers: shown?.view.layers ?? [],
    scale: shown?.view.scale ?? IR_SCALE,
    fields: same ? shown.view.fields : {},
    readable: (same ? shown.view.readable : {}) as Record<string, Field>,
    shownIndex: shown?.index ?? null,
    fresh: hit !== undefined,
    error,
    nextReady: nextKey !== null && store.peek(nextKey) !== undefined,
    nextError: nextKey ? store.error(nextKey) : undefined,
    /** Missing comparison layers of the frame on screen; empty while it is still loading. */
    failed: hit?.failed ?? {},
    retryPart,
    retrying: (id: string) => nowKey !== null && store.patching(nowKey, id),
    retry: () => { if (nowKey) store.retry(nowKey); },
  };
}
