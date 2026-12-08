import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import type { Field, FieldKind } from "../lib/fields";

/**
 * Raw-field cache shared by every panel. A 1125x875 float32 field is ~3.9 MB, so
 * the cache is bounded (least recently used out) rather than holding a whole run.
 */
const MAX_ENTRIES = 18;
const cache = new Map<string, Promise<Field | null>>();

function key(runId: string, index: number, kind: FieldKind) {
  return `${runId}|${index}|${kind}`;
}

export function loadField(runId: string, index: number, kind: FieldKind): Promise<Field | null> {
  const k = key(runId, index, kind);
  let p = cache.get(k);
  if (p) {
    cache.delete(k);            // re-insert: most recently used goes last
    cache.set(k, p);
    return p;
  }
  p = api.field(runId, index, kind);
  // null ("no such field") is cached like a hit: a frame without truth stays without
  // truth. Only an aborted request rejects, and that entry must not stick.
  p.catch(() => cache.delete(k));
  cache.set(k, p);
  while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
  return p;
}

export type FieldSet = Partial<Record<FieldKind, Field>>;

/**
 * The requested fields for one frame. `status` is "ready" once every requested
 * kind has resolved -- present or confirmed absent.
 */
export function useFields(runId: string | null, index: number, kinds: FieldKind[], enabled: boolean) {
  const [state, setState] = useState<{ id: string; fields: FieldSet; ready: boolean }>({
    id: "", fields: {}, ready: false,
  });
  const wanted = kinds.join(",");
  const id = `${runId}|${index}|${wanted}`;
  const live = useRef(id);
  live.current = id;

  useEffect(() => {
    if (!enabled || !runId || !wanted) return;
    const list = wanted.split(",") as FieldKind[];
    Promise.all(list.map((k) => loadField(runId, index, k))).then((results) => {
      if (live.current !== id) return;           // frame moved on; drop stale fields
      const fields: FieldSet = {};
      results.forEach((f, i) => { if (f) fields[list[i]] = f; });
      setState({ id, fields, ready: true });
    });
  }, [enabled, runId, index, wanted, id]);

  const current = state.id === id;
  return {
    fields: current ? state.fields : {},
    status: !enabled ? "idle" as const : current && state.ready ? "ready" as const : "loading" as const,
  };
}
