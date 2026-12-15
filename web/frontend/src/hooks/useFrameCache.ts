import { useCallback, useEffect, useRef } from "react";
import { api } from "../lib/api";
import { preloadOrder, RETAIN_RADIUS } from "../lib/playback";

type Entry = { img: HTMLImageElement; ready: Promise<HTMLImageElement>; loaded: boolean };

/**
 * Decoded-frame cache for the canvas player.
 *
 * Frames are fetched as <img> and `decode()`d before use, so decoding happens off
 * the draw path and a scrub never blocks on it. The cache keeps +/-PRELOAD_RADIUS
 * frames around the cursor warm and drops anything beyond RETAIN_RADIUS so a long
 * run cannot hold every decoded 1125x875 frame in memory.
 */
export function useFrameCache(runId: string | null, count: number) {
  const cache = useRef(new Map<number, Entry>());

  useEffect(() => {
    cache.current = new Map();
  }, [runId]);

  const request = useCallback(
    (index: number): Entry | null => {
      if (!runId || index < 0 || index >= count) return null;
      const existing = cache.current.get(index);
      if (existing) return existing;

      const img = new Image();
      img.decoding = "async";
      img.src = api.frameUrl(runId, index);
      const entry: Entry = {
        img,
        loaded: false,
        ready: img
          .decode()
          .catch(() => undefined)
          .then(() => {
            entry.loaded = img.naturalWidth > 0;
            return img;
          }),
      };
      cache.current.set(index, entry);
      return entry;
    },
    [runId, count],
  );

  /** Warm the window around `cursor` and release frames far outside it. */
  const warm = useCallback(
    (cursor: number) => {
      for (const i of preloadOrder(cursor, count)) request(i);
      for (const key of cache.current.keys()) {
        if (Math.abs(key - cursor) > RETAIN_RADIUS) cache.current.delete(key);
      }
    },
    [request, count],
  );

  return { request, warm };
}
