import { expect, test } from "vitest";
import { hasWebGL, shouldShowGlobe } from "./webgl";

test("shouldShowGlobe is true only with webgl and without reduced motion", () => {
  expect(shouldShowGlobe(true, false)).toBe(true);
  expect(shouldShowGlobe(false, false)).toBe(false);
  expect(shouldShowGlobe(true, true)).toBe(false);
});

test("hasWebGL returns false when canvas getContext yields nothing (e.g. jsdom)", () => {
  expect(hasWebGL()).toBe(false);
});
