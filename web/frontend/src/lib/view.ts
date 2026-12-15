// Shared zoom/pan state for the synchronised comparison panels. The view is kept
// in image-pixel space, so every panel -- whatever its on-screen size -- shows the
// identical region and a zoom in one is exactly a zoom in all three.

export type View = {
  /** Magnification relative to "whole image fits the panel width". 1 = fit. */
  zoom: number;
  /** Image-pixel coordinate at the panel centre. */
  cx: number;
  cy: number;
};

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 16;

export function fitView(width: number, height: number): View {
  return { zoom: 1, cx: width / 2, cy: height / 2 };
}

/** Source rectangle (image px) visible at this view in a panel of the image's aspect. */
export function visibleRect(view: View, width: number, height: number) {
  const w = width / view.zoom;
  const h = height / view.zoom;
  return { x: view.cx - w / 2, y: view.cy - h / 2, w, h };
}

/** Keep the visible window inside the image. */
export function clampView(view: View, width: number, height: number): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom));
  const halfW = width / zoom / 2;
  const halfH = height / zoom / 2;
  return {
    zoom,
    cx: Math.min(width - halfW, Math.max(halfW, view.cx)),
    cy: Math.min(height - halfH, Math.max(halfH, view.cy)),
  };
}

/**
 * Zoom by `factor` keeping the image point under the cursor fixed on screen.
 * (fx, fy) is the cursor's position as a 0..1 fraction of the panel.
 */
export function zoomAt(view: View, factor: number, fx: number, fy: number, width: number, height: number): View {
  const before = visibleRect(view, width, height);
  const px = before.x + fx * before.w;
  const py = before.y + fy * before.h;
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor));
  const w = width / zoom;
  const h = height / zoom;
  return clampView({ zoom, cx: px - (fx - 0.5) * w, cy: py - (fy - 0.5) * h }, width, height);
}

/** Pan by a screen-space drag of (dx, dy) fractions of the panel size. */
export function panBy(view: View, dfx: number, dfy: number, width: number, height: number): View {
  const r = visibleRect(view, width, height);
  return clampView({ ...view, cx: view.cx - dfx * r.w, cy: view.cy - dfy * r.h }, width, height);
}

/** Panel fraction (0..1) to integer image pixel (column, row). */
export function pixelAt(view: View, fx: number, fy: number, width: number, height: number) {
  const r = visibleRect(view, width, height);
  return { x: Math.floor(r.x + fx * r.w), y: Math.floor(r.y + fy * r.h) };
}
