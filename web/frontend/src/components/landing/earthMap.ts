import texture from "../../assets/landing/earth-texture-blue-marble.jpg";

// What the two globes share (the hero's turning Earth and the orbit to Fani):
// NASA's Blue Marble cloud map as bytes, and the page's moonlight ink as a palette.

export type Rgb = [number, number, number];

/** The cloud map, equirectangular and greyscale: one byte a pixel, 180W at column 0. */
export interface EarthMap {
  tex: Uint8Array;
  width: number;
  height: number;
}

export function readHex(el: Element, name: string, fallback: Rgb): Rgb {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  const m = /^#([0-9a-f]{6})$/i.exec(v);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The page's moonlight treatment (greyscale, contrast 1.12, brightness 0.94,
 * multiplied onto --moon-ink, lightened by --bg), as a 256-entry palette. */
export function moonlightPalette(ink: Rgb, bg: Rgb): Uint32Array {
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

/** The moonlight palette in the tokens in force on `el`. */
export function paletteFor(el: Element): Uint32Array {
  return moonlightPalette(readHex(el, "--moon-ink", [189, 220, 247]), readHex(el, "--bg", [5, 7, 12]));
}

/** An image's pixels, read through a scratch canvas. */
export async function readPixels(src: string): Promise<ImageData> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  const scratch = document.createElement("canvas");
  scratch.width = img.naturalWidth;
  scratch.height = img.naturalHeight;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2D canvas");
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, scratch.width, scratch.height);
}

let pending: Promise<EarthMap> | null = null;

/** The cloud map, fetched and decoded once for the page. A failure is not kept. */
export function loadEarthMap(): Promise<EarthMap> {
  pending ??= readPixels(texture).then(({ data, width, height }) => {
    const tex = new Uint8Array(width * height);
    for (let i = 0, j = 0; j < tex.length; i += 4, j++) tex[j] = data[i];   // already greyscale
    return { tex, width, height };
  }).catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

/** True when the visitor asked the browser to spare data. */
export function savesData(): boolean {
  return Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
}
