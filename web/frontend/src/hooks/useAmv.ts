import { useEffect, useState } from "react";
import { api, type AmvReport } from "../lib/api";

/** Reports are memoised on the server too; this keeps a tab switch instant. */
const cache = new Map<string, Promise<AmvReport | null>>();

export function loadAmv(runId: string, index: number): Promise<AmvReport | null> {
  const key = `${runId}|${index}`;
  let p = cache.get(key);
  if (!p) {
    p = api.amv(runId, index);
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

export function useAmv(runId: string | null, index: number, enabled: boolean) {
  const [state, setState] = useState<{ key: string; data: AmvReport | null }>({ key: "", data: null });
  const [loading, setLoading] = useState(false);
  const key = `${runId}|${index}`;

  useEffect(() => {
    if (!enabled || !runId) return;
    let live = true;
    setLoading(true);
    loadAmv(runId, index).then((data) => {
      if (!live) return;
      setState({ key, data });
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [enabled, runId, index, key]);

  return { data: state.key === key ? state.data : null, loading };
}
