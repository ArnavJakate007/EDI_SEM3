import type { Field } from "./fields";

/**
 * Model-vs-baseline advantage map. The frame is cut into square tiles; each tile
 * compares the MEAN ABSOLUTE ERROR of the model against the Farneback baseline
 * over the pixels where model, truth and baseline are all finite.
 *
 *   margin = baselineMAE - modelMAE     (positive: the model is closer to truth)
 *
 * A tile is "equal" when |margin| <= tau. The tolerance is explicit and shown in
 * the legend: the pooled improvement is ~0.08 K, so on a single frame most tiles
 * are expected to be about equal, and the map must say so rather than crown a
 * winner everywhere. This is a descriptive picture of ONE frame, not a
 * significance test.
 */
export const ADVANTAGE_TILE_PX = 32;
export const ADVANTAGE_TAU_K = 0.05;

export type TileState = "model" | "baseline" | "equal" | "invalid";

export type Tile = {
  state: TileState;
  /** Valid pixels in the tile (model, truth and baseline all finite). */
  n: number;
  modelMae: number;
  baselineMae: number;
  /** baselineMae - modelMae, in K. NaN for an invalid tile. */
  margin: number;
};

export type Shares = Record<TileState, number>;

export type AdvantageMap = {
  tile: number;
  tau: number;
  tilesX: number;
  tilesY: number;
  width: number;
  height: number;
  tiles: Tile[];
  /** Fraction of VALID tiles in each state (invalid is the fraction of all tiles). */
  shares: Shares;
  validTiles: number;
};

export function advantageMap(
  model: Field, truth: Field, baseline: Field,
  tile = ADVANTAGE_TILE_PX, tau = ADVANTAGE_TAU_K,
): AdvantageMap {
  const { width, height } = model;
  for (const f of [truth, baseline]) {
    if (f.width !== width || f.height !== height) throw new Error("field shape mismatch");
  }
  const tilesX = Math.ceil(width / tile);
  const tilesY = Math.ceil(height / tile);
  const tiles: Tile[] = [];
  const counts: Record<TileState, number> = { model: 0, baseline: 0, equal: 0, invalid: 0 };

  for (let ty = 0; ty < tilesY; ty += 1) {
    for (let tx = 0; tx < tilesX; tx += 1) {
      let n = 0, sm = 0, sb = 0;
      const y1 = Math.min(height, (ty + 1) * tile);
      const x1 = Math.min(width, (tx + 1) * tile);
      for (let y = ty * tile; y < y1; y += 1) {
        for (let x = tx * tile; x < x1; x += 1) {
          const i = y * width + x;
          const t = truth.data[i];
          const em = Math.abs(model.data[i] - t);
          const eb = Math.abs(baseline.data[i] - t);
          if (!Number.isFinite(em) || !Number.isFinite(eb)) continue;
          n += 1; sm += em; sb += eb;
        }
      }
      if (n === 0) {
        tiles.push({ state: "invalid", n: 0, modelMae: NaN, baselineMae: NaN, margin: NaN });
        counts.invalid += 1;
        continue;
      }
      const modelMae = sm / n;
      const baselineMae = sb / n;
      const margin = baselineMae - modelMae;
      const state: TileState = margin > tau ? "model" : margin < -tau ? "baseline" : "equal";
      tiles.push({ state, n, modelMae, baselineMae, margin });
      counts[state] += 1;
    }
  }

  const validTiles = counts.model + counts.baseline + counts.equal;
  const share = (c: number) => (validTiles ? c / validTiles : 0);
  return {
    tile, tau, tilesX, tilesY, width, height, tiles, validTiles,
    shares: {
      model: share(counts.model), baseline: share(counts.baseline), equal: share(counts.equal),
      invalid: tiles.length ? counts.invalid / tiles.length : 0,
    },
  };
}

/** The tile under a pixel, or null outside the frame. */
export function tileAt(map: AdvantageMap, x: number, y: number): Tile | null {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
  return map.tiles[Math.floor(y / map.tile) * map.tilesX + Math.floor(x / map.tile)] ?? null;
}

export type AdvantagePalette = { model: string; baseline: string; equal: string; invalid: string };

/**
 * Paint the map onto a canvas at field resolution. Colour is never the only cue:
 * model tiles are hatched "/", baseline tiles "\", equal tiles dotted, invalid
 * tiles left empty. Opacity of the fill grows with the size of the margin (up to
 * 4 tau), so a barely-better tile does not look like a decisive one.
 */
export function paintAdvantage(ctx: CanvasRenderingContext2D, map: AdvantageMap, palette: AdvantagePalette) {
  ctx.clearRect(0, 0, map.width, map.height);
  const t = map.tile;
  for (let ty = 0; ty < map.tilesY; ty += 1) {
    for (let tx = 0; tx < map.tilesX; tx += 1) {
      const tile = map.tiles[ty * map.tilesX + tx];
      if (tile.state === "invalid") continue;
      const x = tx * t, y = ty * t;
      const w = Math.min(t, map.width - x), h = Math.min(t, map.height - y);
      const colour = palette[tile.state];
      const strength = tile.state === "equal"
        ? 0.25
        : 0.3 + 0.5 * Math.min(1, (Math.abs(tile.margin) - map.tau) / (3 * map.tau));
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.globalAlpha = strength;
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = colour;
      ctx.fillStyle = colour;
      ctx.lineWidth = 1.5;
      if (tile.state === "equal") {
        for (let dy = 6; dy < h; dy += 10) for (let dx = 6; dx < w; dx += 10) ctx.fillRect(x + dx, y + dy, 2, 2);
      } else {
        const dir = tile.state === "model" ? 1 : -1;      // "/" vs "\"
        ctx.beginPath();
        for (let k = -h; k < w + h; k += 10) {
          if (dir === 1) { ctx.moveTo(x + k, y + h); ctx.lineTo(x + k + h, y); }
          else { ctx.moveTo(x + k, y); ctx.lineTo(x + k + h, y + h); }
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
