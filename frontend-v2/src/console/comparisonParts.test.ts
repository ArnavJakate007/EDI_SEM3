import { describe, expect, it } from "vitest";
import type { Pic } from "../api/source";
import type { Field } from "../domain/field";
import { IR_SCALE, withPart, type FrameView } from "./useLayers";

const pic = (name: string) => ({ source: name as unknown as CanvasImageSource, width: 2, height: 2 }) as Pic;
const field: Field = { width: 2, height: 2, data: new Float32Array(4) };
const empty: FrameView = {
  fields: {}, readable: {}, scale: IR_SCALE, failed: {},
  layers: [{ id: "truth", label: "Truth", role: "truth", pic: null }, { id: "model", label: "Model", role: "model", pic: null }, { id: "baseline", label: "Baseline", role: "baseline", pic: null }],
};

describe("comparison layers", () => {
  const partial = [
    { id: "truth" as const, pic: pic("t"), field },
    { id: "model" as const, pic: pic("m"), field },
    { id: "baseline" as const, pic: null, field: null, error: "baseline 500" },
  ].reduce(withPart, empty);

  it("keeps the layers that loaded when one did not", () => {
    expect(partial.layers.map((l) => l.pic !== null)).toEqual([true, true, false]);
    expect(Object.keys(partial.failed)).toEqual(["baseline"]);
    expect(partial.fields.model).toBe(field);
    expect(partial.fields.farneback).toBeNull();
  });

  it("a successful retry fills that layer and leaves the others exactly as they were", () => {
    const next = withPart(partial, { id: "baseline", pic: pic("b"), field });
    expect(next.failed).toEqual({});
    expect(next.layers[2].pic).not.toBeNull();
    expect(next.layers[2].error).toBeUndefined();
    expect(next.layers[1]).toBe(partial.layers[1]);
  });

  it("marks a layer whose picture arrived but whose values did not", () => {
    const next = withPart(partial, { id: "baseline", pic: pic("b"), field: null, error: "field 500" });
    expect(next.layers[2].pic).not.toBeNull();
    expect(next.failed.baseline).toBe("field 500");
  });
});
