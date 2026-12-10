// A viewport over an image: scale (screen px per image px) and the image point at the centre.

export type View = { scale: number; cx: number; cy: number };
export type Size = { w: number; h: number };
export type FitMode = "fit" | "fill";

export function baseScale(image: Size, box: Size, mode: FitMode): number {
  const sx = box.w / image.w, sy = box.h / image.h;
  return mode === "fit" ? Math.min(sx, sy) : Math.max(sx, sy);
}

export function initialView(image: Size, box: Size, mode: FitMode): View {
  return { scale: baseScale(image, box, mode), cx: image.w / 2, cy: image.h / 2 };
}

/** Keep the view from drifting off the image: at least a quarter of the image stays in the box. */
export function clampView(v: View, image: Size, box: Size, minScale: number, maxScale = 24): View {
  const scale = Math.min(maxScale, Math.max(minScale, v.scale));
  const halfW = box.w / 2 / scale, halfH = box.h / 2 / scale;
  const slackX = Math.max(0, halfW - image.w * 0.25), slackY = Math.max(0, halfH - image.h * 0.25);
  return {
    scale,
    cx: Math.min(image.w + slackX, Math.max(-slackX, v.cx)),
    cy: Math.min(image.h + slackY, Math.max(-slackY, v.cy)),
  };
}

export function screenToImage(v: View, box: Size, sx: number, sy: number): [number, number] {
  return [(sx - box.w / 2) / v.scale + v.cx, (sy - box.h / 2) / v.scale + v.cy];
}

export function imageToScreen(v: View, box: Size, ix: number, iy: number): [number, number] {
  return [(ix - v.cx) * v.scale + box.w / 2, (iy - v.cy) * v.scale + box.h / 2];
}

/** Zoom about a screen point so the image point under it stays put. */
export function zoomAt(v: View, box: Size, sx: number, sy: number, factor: number): View {
  const [ix, iy] = screenToImage(v, box, sx, sy);
  const scale = v.scale * factor;
  return { scale, cx: ix - (sx - box.w / 2) / scale, cy: iy - (sy - box.h / 2) / scale };
}

/** Pixel centre → [lat, lon]. Row 0 is the northern edge (the product's PNGs are rendered north-first). bbox = [minLon, minLat, maxLon, maxLat]. */
export function pixelToLatLon(bbox: readonly [number, number, number, number], image: Size, x: number, y: number): [number, number] {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  return [maxLat - ((y + 0.5) / image.h) * (maxLat - minLat), minLon + ((x + 0.5) / image.w) * (maxLon - minLon)];
}
