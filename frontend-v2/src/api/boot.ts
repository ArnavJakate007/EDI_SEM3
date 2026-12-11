import { demoSource } from "./demo";
import { backendReachable, liveSource } from "./live";
import type { RunSource } from "./source";

export type Boot = { source: RunSource; note: string };

let booting: Promise<Boot> | null = null;
let bootedFor: string | null = null;

/**
 * Pick the data source once per page and share it between views: the live backend when it answers
 * /api/health and has runs, otherwise the labelled demo. `?source=demo|live` forces one.
 */
export function bootSource(): Promise<Boot> {
  const forced = new URLSearchParams(window.location.search).get("source");
  if (booting && bootedFor === forced) return booting;
  bootedFor = forced;
  booting = (async () => {
    if (forced === "demo") return { source: demoSource(), note: "" };
    // A second, more patient look before settling on the demo: one slow answer is not an absent backend.
    if (forced === "live" || (await backendReachable()) || (await backendReachable(4000))) {
      const s = liveSource();
      try {
        const r = await s.runs();
        if (r.length === 0) return { source: demoSource(), note: "backend reachable, but it has no runs yet" };
        return { source: s, note: "" };
      } catch (e) {
        return { source: demoSource(), note: `backend error (${e instanceof Error ? e.message : e})` };
      }
    }
    return { source: demoSource(), note: "" };
  })();
  return booting;
}
