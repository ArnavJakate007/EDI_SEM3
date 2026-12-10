import type { Field } from "../domain/field";
import type { ExportJob, FieldKind, FrameMetadata, HeadToHead, IngestStatus, Manifest, ModelHealth, Report, RunSummary, Validation, WindComparison, WindVector } from "./types";

/** What the Console needs from a data provider. The live API and the demo both implement it. */
export type Pic = { source: CanvasImageSource; width: number; height: number };
export type PicKind = "model" | "truth" | "farneback";

export interface RunSource {
  readonly kind: "live" | "demo";
  /** Short banner text; never claims demo data is real. */
  readonly banner: string;
  readonly modelName: string;
  readonly baselineName: string;
  runs(): Promise<RunSummary[]>;
  manifest(runId: string): Promise<Manifest>;
  metadata(runId: string, index: number): Promise<FrameMetadata>;
  /** Rendered frame. `truth` / `farneback` reject when the run is not a holdout run. */
  picture(runId: string, index: number, kind: PicKind): Promise<Pic>;
  /** Exact kelvin values, or null where the run does not carry that field. */
  field(runId: string, index: number, kind: FieldKind): Promise<Field | null>;
  validation(runId: string): Promise<Validation | null>;

  // ── Research view. Every method resolves null where the backend (or the demo) has nothing to offer;
  //    the UI then explains what is missing instead of drawing something. ──
  /** report.json from `sattsr evaluate`, or null. */
  report(runId: string): Promise<Report | null>;
  headToHead(runId: string): Promise<HeadToHead | null>;
  /** Image-motion vectors for one synthetic frame, or null when the source cannot derive them. */
  motion(runId: string, index: number): Promise<MotionData | null>;
  /** Service health and ingest cache; live backend only. */
  modelHealth(): Promise<ModelHealth | null>;
  ingest(): Promise<IngestStatus | null>;
  exports(runId: string): Promise<ExportJob[] | null>;
  /** Queue a real backend export; absent on sources that cannot export. */
  startExport?(runId: string, format: string, start: number, end: number): Promise<ExportJob>;
  /** Download links the backend can serve for this run (absent entries are not offered). */
  downloads(runId: string, has: { report: boolean; validation: boolean }): Array<{ label: string; href: string; detail: string }>;
}

/**
 * Motion for one frame, normalised across sources. Live: the backend's /amv report (Farnebäck-derived
 * vectors, scored against NOAA's operational winds when a granule is available). Demo: block matching
 * on the generated scene, labelled as such.
 */
export type MotionData = {
  method: string;
  /** Pair the vectors were tracked between (frame indices) and the elapsed seconds. */
  bracket: [number, number]; dtSeconds: number | null;
  sets: Array<{ label: string; role: "observed" | "model" | "truth"; vectors: WindVector[]; comparison?: WindComparison | null }>;
  reference: { product: string; count: number; vectors: WindVector[]; note: string | null } | null;
  notes: string[];
}

/** Promise cache with a size cap; failed loads are not kept. */
export class Cache<V> {
  private map = new Map<string, Promise<V>>();
  constructor(private cap = 48) {}
  get(key: string, make: () => Promise<V>): Promise<V> {
    const hit = this.map.get(key);
    if (hit) { this.map.delete(key); this.map.set(key, hit); return hit; }
    const p = make().catch((e) => { this.map.delete(key); throw e; });
    this.map.set(key, p);
    if (this.map.size > this.cap) this.map.delete(this.map.keys().next().value as string);
    return p;
  }
}
