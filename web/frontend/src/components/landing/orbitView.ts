import { GEO_ORBIT_RADII, type BBox } from "../../lib/geo";
import type { EarthMap } from "./earthMap";

// The orbit's camera and its renderer. The camera stands where a geostationary
// satellite stands, 6.61 Earth radii out, so at 0N 74E the globe is the disc
// INSAT-3DR sees. The storm's first INSAT frame is drawn on that globe at its own
// latitudes and longitudes, so zooming in arrives at the frame itself.

const D = GEO_ORBIT_RADII;
/** Scales a tangent-plane offset so the Earth's limb sits at radius 1. */
const LIMB = Math.sqrt(D * D - 1);
const RAD = Math.PI / 180;

export interface Camera {
  /** The point under the camera, degrees. */
  lat: number;
  lon: number;
}

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

/**
 * Where a place lands on the disc seen by `cam`, in limb radii: x east, y north,
 * the limb at 1. Null when it is round the far side.
 */
export function projectPoint(lat: number, lon: number, cam: Camera): Point | null {
  const phi = lat * RAD, lam = (lon - cam.lon) * RAD, tilt = cam.lat * RAD;
  const xe = Math.cos(phi) * Math.sin(lam);
  const ye = Math.sin(phi);
  const ze = Math.cos(phi) * Math.cos(lam);
  const y = ye * Math.cos(tilt) - ze * Math.sin(tilt);
  const z = ye * Math.sin(tilt) + ze * Math.cos(tilt);
  if (z < 1 / D) return null;                          // beyond the horizon
  return { x: (xe / (D - z)) * LIMB, y: (y / (D - z)) * LIMB };
}

export interface View {
  /** Disc centre and limb radius, in CSS pixels of the canvas. */
  cx: number;
  cy: number;
  r: number;
  /** The part of the canvas drawn: closes from the disc's box to the frame's. */
  window: Rect;
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/**
 * The globe on its way from a whole disc (`zoom` 0) to the storm's frame filling
 * `frame` (`zoom` 1). The storm's centre travels in a straight line while the disc
 * grows by a constant ratio, so the approach reads as one steady descent.
 */
export function viewAt(cam: Camera, zoom: number, stage: { w: number; h: number }, frame: Rect, bbox: BBox): View {
  const r0 = Math.min(stage.h * 0.42, stage.w * 0.3);
  const start = { x: Math.min(frame.x + frame.w / 2, stage.w - r0), y: stage.h / 2 };
  const [west, south, east, north] = bbox;
  const midLat = (south + north) / 2, midLon = (west + east) / 2;
  const target = projectPoint(midLat, midLon, cam);
  const left = projectPoint(midLat, west, cam), right = projectPoint(midLat, east, cam);
  if (zoom <= 0 || !target || !left || !right) {
    return { cx: start.x, cy: start.y, r: r0, window: { x: start.x - r0, y: start.y - r0, w: 2 * r0, h: 2 * r0 } };
  }
  const r1 = frame.w / (right.x - left.x);
  const r = r0 * Math.pow(r1 / r0, zoom);
  const sx = lerp(start.x + target.x * r0, frame.x + frame.w / 2, zoom);
  const sy = lerp(start.y - target.y * r0, frame.y + frame.h / 2, zoom);
  return {
    cx: sx - target.x * r,
    cy: sy + target.y * r,
    r,
    window: {
      x: lerp(start.x - r0, frame.x, zoom),
      y: lerp(start.y - r0, frame.y, zoom),
      w: lerp(2 * r0, frame.w, zoom),
      h: lerp(2 * r0, frame.h, zoom),
    },
  };
}

/** Sine of latitude to latitude, tabulated: the renderer asks once a pixel. */
const ASIN_N = 4096;
const ASIN = new Float32Array(ASIN_N + 2);
for (let i = 0; i < ASIN.length; i++) ASIN[i] = Math.asin(Math.min(1, (i / ASIN_N) * 2 - 1));

/** atan2 to 1e-5 rad, a quarter of the time of the exact one. */
function atan2Fast(y: number, x: number): number {
  const ax = Math.abs(x), ay = Math.abs(y);
  const hi = ax > ay ? ax : ay;
  if (hi === 0) return 0;
  const t = (ax > ay ? ay : ax) / hi, t2 = t * t;
  let a = t * (0.9998660 + t2 * (-0.3302995 + t2 * (0.1801410 + t2 * (-0.0851330 + t2 * 0.0208351))));
  if (ay > ax) a = Math.PI / 2 - a;
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}

export interface Inset {
  image: ImageData;
  bbox: BBox;
}

/**
 * Draws the globe into `out` (bw x bh RGBA pixels covering `view.window`): the cloud
 * map in moonlight with limb darkening, at `light` of its full strength, and over it
 * the storm's frame at `frameAlpha` in its own colours, never toned, because it is data.
 */
export function paintGlobe(
  out: Uint32Array, bw: number, bh: number, view: View, cam: Camera,
  map: EarthMap, palette: Uint32Array, inset: Inset | null, frameAlpha: number, light = 1,
): void {
  const { tex, width: texW, height: texH } = map;
  const { window: win, cx, cy, r } = view;
  const stepX = win.w / bw, stepY = win.h / bh;
  const sinT = Math.sin(cam.lat * RAD), cosT = Math.cos(cam.lat * RAD);
  const lon0 = cam.lon * RAD;
  const edge = r / Math.max(stepX, stepY);             // limb radius in output pixels, for its soft edge
  const drawInset = inset !== null && frameAlpha > 0;
  const [west, south, east, north] = inset?.bbox ?? [0, 0, 0, 0];
  const px = inset?.image.data, pw = inset?.image.width ?? 0, ph = inset?.image.height ?? 0;

  for (let j = 0; j < bh; j++) {
    const ny = (cy - (win.y + (j + 0.5) * stepY)) / r;
    const ty = ny / LIMB;
    for (let i = 0, o = j * bw; i < bw; i++, o++) {
      const nx = (win.x + (i + 0.5) * stepX - cx) / r;
      const rr = nx * nx + ny * ny;
      if (rr >= 1) { out[o] = 0; continue; }
      const tx = nx / LIMB;
      const a = 1 + tx * tx + ty * ty;
      const s = (D - Math.sqrt(Math.max(0, D * D - a * (D * D - 1)))) / a;
      const x = s * tx, y = s * ty, z = D - s;
      const ye = y * cosT + z * sinT, ze = z * cosT - y * sinT;

      const q = (ye + 1) * 0.5 * ASIN_N, qi = q | 0;
      const lat = ASIN[qi] + (ASIN[qi + 1] - ASIN[qi]) * (q - qi);
      const lon = atan2Fast(x, ze) + lon0;

      let u = (lon / (2 * Math.PI) + 0.5) % 1;
      if (u < 0) u += 1;
      u *= texW;
      const u0 = u | 0, uf = u - u0, u1 = u0 + 1 >= texW ? 0 : u0 + 1;
      const v = Math.min(texH - 1.001, Math.max(0, (0.5 - lat / Math.PI) * (texH - 1)));
      const v0 = v | 0, vf = v - v0, row = v0 * texW, next = row + texW;
      const top = tex[row + u0] * (1 - uf) + tex[row + u1] * uf;
      const bottom = tex[next + u0] * (1 - uf) + tex[next + u1] * uf;

      const mu = Math.max(0, (z * D - 1) / (s * Math.sqrt(a)));            // cosine to the camera
      const cover = Math.min(1, (1 - Math.sqrt(rr)) * edge);
      const ground = palette[((top * (1 - vf) + bottom * vf) * (0.4 + 0.6 * Math.sqrt(mu)) * cover * light) | 0];

      if (drawInset && px) {
        const latD = lat / RAD, lonD = lon / RAD;
        if (latD >= south && latD <= north && lonD >= west && lonD <= east) {
          const fx = Math.min(pw - 1.001, Math.max(0, ((lonD - west) / (east - west)) * pw - 0.5));
          const fy = Math.min(ph - 1.001, Math.max(0, ((north - latD) / (north - south)) * ph - 0.5));
          const ix = fx | 0, iy = fy | 0, gx = fx - ix, gy = fy - iy;
          const p00 = (iy * pw + ix) * 4, p01 = p00 + 4, p10 = p00 + pw * 4, p11 = p10 + 4;
          const w00 = (1 - gx) * (1 - gy), w01 = gx * (1 - gy), w10 = (1 - gx) * gy, w11 = gx * gy;
          const k = frameAlpha, g = 1 - k;
          const red = (px[p00] * w00 + px[p01] * w01 + px[p10] * w10 + px[p11] * w11) * k + (ground & 255) * g;
          const green = (px[p00 + 1] * w00 + px[p01 + 1] * w01 + px[p10 + 1] * w10 + px[p11 + 1] * w11) * k + ((ground >> 8) & 255) * g;
          const blue = (px[p00 + 2] * w00 + px[p01 + 2] * w01 + px[p10 + 2] * w10 + px[p11 + 2] * w11) * k + ((ground >> 16) & 255) * g;
          out[o] = (255 << 24) | ((blue | 0) << 16) | ((green | 0) << 8) | (red | 0);
          continue;
        }
      }
      out[o] = ground;
    }
  }
}

/** The frame's outline on the disc, as canvas points: its sides are parallels and meridians. */
export function outline(bbox: BBox, cam: Camera, view: View, steps = 12): Point[] {
  const [west, south, east, north] = bbox;
  const corners: [number, number][] = [[north, west], [north, east], [south, east], [south, west], [north, west]];
  const points: Point[] = [];
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < steps; i++) {
      const f = i / steps;
      const p = projectPoint(lerp(corners[c][0], corners[c + 1][0], f), lerp(corners[c][1], corners[c + 1][1], f), cam);
      if (!p) return [];
      points.push({ x: view.cx + p.x * view.r, y: view.cy - p.y * view.r });
    }
  }
  return points;
}
