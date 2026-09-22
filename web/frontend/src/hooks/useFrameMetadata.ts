import { useCallback, useEffect, useRef, useState } from "react";
import { api, type FrameMetadata } from "../lib/api";

/**
 * Per-frame metadata with a per-run client cache. Classification can run optical
 * flow server-side, so each (run, frame) is fetched once and remembered, and
 * neighbours are prefetched so stepping does not wait on the network.
 *
 * Resolved entries are read synchronously during render: during playback the
 * badge for frame i is either frame i's metadata or nothing -- never frame i-1's.
 */
export function useFrameMetadata(runId: string | null, index: number, count: number) {
  const pending = useRef(new Map<number, Promise<FrameMetadata | null>>());
  const resolved = useRef(new Map<number, FrameMetadata>());
  const failed = useRef(new Set<number>());
  const [, bump] = useState(0);
  const currentRun = useRef(runId);
  currentRun.current = runId;

  useEffect(() => {
    pending.current = new Map();
    resolved.current = new Map();
    failed.current = new Set();
    bump((n) => n + 1);
  }, [runId]);

  const load = useCallback(
    (i: number): Promise<FrameMetadata | null> => {
      if (!runId || i < 0 || i >= count) return Promise.resolve(null);
      const hit = resolved.current.get(i);
      if (hit) return Promise.resolve(hit);
      let p = pending.current.get(i);
      if (!p) {
        const forRun = runId;
        p = api.frameMetadata(runId, i).catch(() => null).then((data) => {
          if (currentRun.current !== forRun) return data;   // run changed; drop it
          pending.current.delete(i);
          if (data) {
            resolved.current.set(i, data);
            failed.current.delete(i);
          } else {
            failed.current.add(i);   // retried on the next request, not cached as empty
          }
          bump((n) => n + 1);
          return data;
        });
        pending.current.set(i, p);
      }
      return p;
    },
    [runId, count],
  );

  useEffect(() => {
    load(index);
    load(index + 1);
    load(index - 1);
  }, [index, load]);

  const data = resolved.current.get(index) ?? null;
  const status: "ready" | "error" | "loading" | "idle" =
    !runId || count === 0 ? "idle"
      : data ? "ready"
      : failed.current.has(index) ? "error"
      : "loading";

  return { data, status, load, peek: (i: number) => resolved.current.get(i) ?? null };
}
