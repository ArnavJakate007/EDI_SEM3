import { COLORMAPS, type ColormapName } from "./colormaps";
import { absError, difference, type Field } from "./fields";
import { sigmaField } from "./uncertainty";

/** Exactly one canvas overlay shows at a time; "none" is a real choice. */
export type OverlayKind = "none" | "error" | "variance" | "flow" | "advantage";

export type OverlayState = { kind: OverlayKind; opacity: number; colormap: ColormapName };

export const DEFAULT_OVERLAY: OverlayState = { kind: "none", opacity: 0.5, colormap: "viridis" };

/**
 * Fixed error scale, in Kelvin. Fixed rather than per-frame so the same colour means
 * the same error on every frame while scrubbing; RMSE here is ~2 K, so 10 K keeps
 * the bulk of the field in the lower-middle of the map and saturates only outliers.
 */
export const ERROR_MAX_K = 10;

/** Top of the uncertainty scale, in Kelvin. Well past the run-level RMSE of ~2 K. */
export const MAX_SIGMA_K = 6;

export function isDiverging(name: ColormapName): boolean {
  return COLORMAPS.find((c) => c.id === name)?.diverging ?? false;
}

/**
 * The uncertainty an overlay shows: predicted sigma in Kelvin, on a fixed 0-6 K
 * scale so the same colour means the same doubt on every frame.
 */
export function varianceLayer(variance: Field, maxSigmaK = MAX_SIGMA_K) {
  return { field: sigmaField(variance), vmin: 0, vmax: maxSigmaK, signed: false };
}

/**
 * The error field an overlay shows, and its colour range. A sequential map shows
 * magnitude |model - truth|; a diverging map shows the signed error, so warm
 * (model too warm) and cold biases separate.
 */
export function errorLayer(model: Field, truth: Field, colormap: ColormapName) {
  return isDiverging(colormap)
    ? { field: difference(model, truth), vmin: -ERROR_MAX_K, vmax: ERROR_MAX_K, signed: true }
    : { field: absError(model, truth), vmin: 0, vmax: ERROR_MAX_K, signed: false };
}
