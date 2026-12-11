import { useEffect, useState } from "react";
import type { RunSource } from "../api/source";
import type { FrameMetadata } from "../api/types";
import { FrameStore } from "./frameStore";

/**
 * Metadata for exactly the frame asked for: null until it has arrived, never the previous frame's. One request at a
 * time (the backend runs optical flow on a first request), so playing or scrubbing cannot pile them up. During
 * playback the next frame's is fetched after this one, so a quick source never shows a gap between frames.
 */
export function useMetadata(source: RunSource | null, runId: string | null, index: number, nextIndex: number | null = null) {
  const [, setTick] = useState(0);
  const [store] = useState(() => new FrameStore<FrameMetadata>(() => setTick((t) => t + 1), { maxInFlight: 1, keep: 32 }));
  const key = source && runId ? `${runId}|${index}` : null;
  useEffect(() => {
    if (!source || !runId || !key) return;
    const want = (i: number) => ({ key: `${runId}|${i}`, load: () => source.metadata(runId, i) });
    store.request(want(index), nextIndex === null ? null : want(nextIndex));
  }, [store, source, runId, index, nextIndex, key]);
  return {
    meta: (key && store.peek(key)) || null,
    error: key ? store.error(key) : undefined,
    retry: () => { if (key) store.retry(key); },
  };
}
