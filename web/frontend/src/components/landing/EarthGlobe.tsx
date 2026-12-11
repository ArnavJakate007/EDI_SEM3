import { useEffect, useRef, useState } from "react";
import texture from "../../assets/landing/earth-texture-blue-marble.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";

/**
 * The hero Earth, turning. A canvas laid exactly over the Apollo 17 photograph
 * wraps NASA's Blue Marble cloud map (equirectangular, greyscale) onto a sphere
 * and turns it west to east, toned in the same moonlight as the photograph.
 *
 * The photograph stays the first paint and the fallback: with reduced motion,
 * Save-Data, no IntersectionObserver or no 2D canvas, this renders nothing
 * visible. The loop only runs while the hero is on screen and the tab is shown.
 */

const PERIOD_S = 120;            // one turn every two minutes
const VIEW_LAT = -10;            // seen a little from the south, as Apollo 17 saw it
const START_LON = 35;            // Africa and Madagascar facing, as in the photograph
const FPS = 30;
const MAX_BACKING = 900;         // backing-store cap in device pixels

// Where the Earth sits in earth-blue-marble-apollo17.jpg (1735 x 1800),
// measured from the photograph, so the globe lands on the same disc.
const DISC_CX = 0.4968;          // of the width
const DISC_CY = 0.4981;          // of the height
const DISC_R = 0.4718;           // of the width

type Rgb = [number, number, number];

function readHex(el: Element, name: string, fallback: Rgb): Rgb {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  const m = /^#([0-9a-f]{6})$/i.exec(v);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The page's moonlight treatment (greyscale, contrast 1.12, brightness 0.94,
 * multiplied onto --moon-ink, lightened by --bg), as a 256-entry palette. */
function moonlightPalette(ink: Rgb, bg: Rgb): Uint32Array {
  const pal = new Uint32Array(256);
  for (let g = 0; g < 256; g++) {
    let v = (g / 255 - 0.5) * 1.12 + 0.5;
    v = Math.min(1, Math.max(0, v * 0.94));
    const r = Math.max(bg[0], Math.round(v * ink[0]));
    const gg = Math.max(bg[1], Math.round(v * ink[1]));
    const b = Math.max(bg[2], Math.round(v * ink[2]));
    pal[g] = (255 << 24) | (b << 16) | (gg << 8) | r;   // RGBA bytes, little-endian
  }
  return pal;
}

interface Projection {
  idx: Int32Array;     // output pixel index
  u: Float32Array;     // texture column at rotation 0
  row: Int32Array;     // texture row offset (row * width)
  shade: Float32Array; // limb darkening x edge coverage
  n: number;
}

function project(cw: number, ch: number, texW: number, texH: number): Projection {
  const cx = DISC_CX * cw, cy = DISC_CY * ch, R = DISC_R * cw;
  const phi = (VIEW_LAT * Math.PI) / 180, sinP = Math.sin(phi), cosP = Math.cos(phi);
  const lon0 = (START_LON * Math.PI) / 180;
  const cap = Math.ceil(Math.PI * (R + 1) * (R + 1));
  const idx = new Int32Array(cap), u = new Float32Array(cap), row = new Int32Array(cap), shade = new Float32Array(cap);
  let n = 0;
  const y0 = Math.max(0, Math.floor(cy - R - 1)), y1 = Math.min(ch - 1, Math.ceil(cy + R + 1));
  const x0 = Math.max(0, Math.floor(cx - R - 1)), x1 = Math.min(cw - 1, Math.ceil(cx + R + 1));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cx, dy = py + 0.5 - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const cover = Math.min(1, Math.max(0, R - dist + 0.5));
      if (cover <= 0 || n >= cap) continue;
      const x = dx / R, yUp = -dy / R;
      const z = Math.sqrt(Math.max(0, 1 - x * x - yUp * yUp));
      const ye = yUp * cosP + z * sinP;
      const ze = z * cosP - yUp * sinP;
      const lat = Math.asin(Math.max(-1, Math.min(1, ye)));
      let lon = Math.atan2(x, ze) + lon0;
      lon = ((lon / (2 * Math.PI) + 0.5) % 1 + 1) % 1;
      idx[n] = py * cw + px;
      u[n] = Math.min(texW - 1e-3, lon * texW);
      row[n] = Math.min(texH - 1, Math.max(0, Math.round((0.5 - lat / Math.PI) * (texH - 1)))) * texW;
      shade[n] = (0.4 + 0.6 * Math.sqrt(z)) * cover;
      n++;
    }
  }
  return { idx, u, row, shade, n };
}

export function EarthGlobe() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [live, setLive] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData || typeof IntersectionObserver !== "function" || typeof ResizeObserver !== "function") return;

    let cancelled = false;
    let raf = 0;
    let onScreen = false;
    let elapsed = 0;           // seconds of rotation actually shown
    let last = 0;
    let tex: Uint8Array | null = null;
    let texW = 0, texH = 0;
    let ctx: CanvasRenderingContext2D | null = null;
    let frame: ImageData | null = null;
    let out: Uint32Array | null = null;
    let proj: Projection | null = null;
    let pal: Uint32Array | null = null;

    const layout = () => {
      if (!tex || !ctx) return;
      const box = canvas.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) return;
      const k = Math.min(window.devicePixelRatio || 1, 1.25, MAX_BACKING / Math.max(box.width, box.height));
      const cw = Math.round(box.width * k), ch = Math.round(box.height * k);
      if (canvas.width !== cw || canvas.height !== ch || !proj) {
        canvas.width = cw;
        canvas.height = ch;
        frame = ctx.createImageData(cw, ch);
        out = new Uint32Array(frame.data.buffer);
        out.fill(pal![0]);                                  // space tones to the ground
        proj = project(cw, ch, texW, texH);
      }
    };

    const draw = () => {
      if (!tex || !ctx || !frame || !out || !proj || !pal) return;
      const { idx, u, row, shade, n } = proj;
      const shift = ((elapsed / PERIOD_S) % 1) * texW;      // west to east: the surface moves right
      const W = texW;
      for (let i = 0; i < n; i++) {
        let x = u[i] - shift;
        if (x < 0) x += W;
        const a = x | 0, f = x - a, b = a + 1 === W ? 0 : a + 1, r = row[i];
        const v = (tex[r + a] * (1 - f) + tex[r + b] * f) * shade[i];
        out[idx[i]] = pal[v | 0];
      }
      ctx.putImageData(frame, 0, 0);
    };

    const tick = (now: number) => {
      raf = 0;
      if (cancelled || !onScreen || document.hidden) return;
      const dt = last ? (now - last) / 1000 : 0;
      if (dt >= 1 / FPS || !last) {
        elapsed += Math.min(dt, 0.25);
        last = now;
        draw();
      }
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (!raf && onScreen && !document.hidden && proj) { last = 0; raf = requestAnimationFrame(tick); }
    };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };

    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) start(); else stop(); });
    const ro = new ResizeObserver(() => { layout(); draw(); });
    const onVisibility = () => (document.hidden ? stop() : start());

    const load = async () => {
      const img = new Image();
      img.decoding = "async";
      img.src = texture;
      try { await img.decode(); } catch { return; }
      if (cancelled) return;
      const scratch = document.createElement("canvas");
      scratch.width = img.naturalWidth;
      scratch.height = img.naturalHeight;
      const sctx = scratch.getContext("2d", { willReadFrequently: true });
      ctx = canvas.getContext("2d", { alpha: false });
      if (!sctx || !ctx) return;
      sctx.drawImage(img, 0, 0);
      const rgba = sctx.getImageData(0, 0, scratch.width, scratch.height).data;
      texW = scratch.width;
      texH = scratch.height;
      tex = new Uint8Array(texW * texH);
      for (let i = 0, j = 0; j < tex.length; i += 4, j++) tex[j] = rgba[i];   // already greyscale
      pal = moonlightPalette(readHex(canvas, "--moon-ink", [189, 220, 247]), readHex(canvas, "--bg", [11, 16, 32]));
      layout();
      draw();
      setLive(true);
      io.observe(canvas);
      ro.observe(canvas);
      document.addEventListener("visibilitychange", onVisibility);
    };

    // The photograph is the first paint; the map loads once the page is idle.
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = hasIdle
      ? window.requestIdleCallback(() => void load(), { timeout: 2500 })
      : window.setTimeout(() => void load(), 1200);

    return () => {
      cancelled = true;
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (hasIdle) window.cancelIdleCallback(idle); else window.clearTimeout(idle);
      setLive(false);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className={`hero__globe${live ? "" : " is-pending"}`} aria-hidden="true" />;
}
