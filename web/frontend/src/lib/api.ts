// Typed client for the FastAPI backend in web/app.py. Shapes mirror its responses.

import { parseField, type Field, type FieldKind } from "./fields";

export type RunSummary = {
  run_id: string;
  sensor: string;
  created_at: string;
  factor: number;
  n_original: number;
  n_synthetic: number;
  input_cadence_minutes: number;
  output_cadence_minutes: number;
  has_report: boolean;
  has_charts: boolean;
  has_validation?: boolean;
  has_variance?: boolean;
  /** The named event the run covers, if one was attached. */
  event?: { kind: string; name: string; season: string } | null;
};

export type ManifestFrame = { index: number; timestamp: string; synthetic: boolean };

/** One best-track fix, as IBTrACS carries it (IMD values for the North Indian basin). */
export type StormFix = {
  time: string;
  lat: number;
  lon: number;
  wind_kt: number | null;
  pressure_hpa: number | null;
  /** IMD grade code, e.g. ESCS; `StormEvent.grades` names it. */
  grade: string | null;
  dist2land_km: number | null;
};

/** A cyclone's identity and whole track, attached by scripts/attach_storm_event.py. */
export type StormEvent = {
  kind: "cyclone";
  name: string;
  sid: string;
  season: string;
  basin: string;
  agency: string;
  peak_wind_kt: number | null;
  peak_grade: string | null;
  /** The first best-track fix over land after the run begins. */
  over_land: { time: string; lat: number; lon: number } | null;
  grades: Record<string, string>;
  source: string;
  source_url: string;
  track: StormFix[];
};

export type Manifest = {
  run_id: string;
  sensor: string;
  created_at: string;
  input_cadence_minutes: number;
  output_cadence_minutes: number;
  factor: number;
  n_original: number;
  n_synthetic: number;
  output_nc: string;
  frames: ManifestFrame[];
  checkpoint: string;
  model_version: string;
  /** Holdout run: skipped observations are ground truth for the synthetic frames. */
  holdout?: boolean;
  validation_nc?: string | null;
  /** The model predicted a per-pixel variance alongside each frame. */
  has_variance?: boolean;
  /** A named event the run covers: a cyclone and its best track. */
  event?: StormEvent | null;
};

export type FrameMetrics = {
  mse: number | null; rmse: number | null; psnr: number | null; ssim: number | null; fsim: number | null;
};

export type ValidationFrame = {
  index: number;
  /** Fractional time between the bracketing observations. */
  t: number;
  truth_timestamp: string;
  bracket: [number, number];
  model: FrameMetrics;
  farneback: FrameMetrics;
};

export type ReliabilityBin = { predicted: number; observed: number; n: number };

export type Validation = {
  factor: number;
  native_cadence_minutes: number;
  frames: ValidationFrame[];
  /** Calibration of the predicted sigma, empty unless the model has a variance head. */
  reliability?: ReliabilityBin[];
};

export type CloudBasis = "observed" | "bracketing_observations" | "insufficient_observations";
export type CloudClass = "clear" | "stratiform" | "convective" | "cyclonic";

export type FrameMetadata = {
  run_id: string;
  sensor: string;
  index: number;
  timestamp: string;
  synthetic: boolean;
  /** [min_lon, min_lat, max_lon, max_lat] of the grid's outer cell edges. */
  bbox: [number, number, number, number];
  coverage_pct: number;
  nan_count: number;
  pixel_count: number;
  cloud_class: CloudClass | null;
  cloud_class_basis: CloudBasis;
  cloud_class_frames: number[];
  subsatellite_lon: number | null;
};

export type MetricTable = Record<string, Record<string, number | null>>;

export type ReportSummary = {
  n_samples?: number;
  methods?: string[];
  counts?: Record<string, number>;
  overall?: MetricTable;
  by_category?: Record<string, MetricTable>;
};

export type HeadToHead = {
  metric: string;
  pooled_margin_vs_farneback: number | null;
  pooled_beats_farneback: boolean | null;
  categories_won: string[];
};

export type Wind = {
  lat: number; lon: number; u: number; v: number; speed: number; direction: number;
};

export type WindComparison = {
  matched: number; derived: number; reference: number;
  speed_bias: number | null; speed_mae: number | null; direction_mae: number | null;
  vector_rmse: number | null; radius_km: number;
};

export type WindSet = {
  label: "observed" | "model" | "truth";
  count: number;
  mean_speed: number | null;
  comparison: WindComparison;
  winds: Wind[];
};

export type AmvReport = {
  index: number;
  timestamp: string;
  bracket: [number, number];
  step_px: number;
  reference: {
    source: string | null; product: string; count: number; winds: Wind[]; note: string | null;
  };
  sets: WindSet[];
};

export type Health = {
  status?: string;
  version: string;
  uptime_seconds?: number;
  requests?: number;
  errors?: number;
  error_rate?: number;
  latency_ms?: { p50: number | null; p95: number | null; max: number | null; samples: number };
  queue_depth?: number;
  gpu?: {
    available: boolean; reason?: string; name?: string;
    used_mb?: number; total_mb?: number; used_pct?: number;
  };
  host?: {
    cpu_percent?: number; ram_used_pct?: number; rss_mb?: number;
    disk_free_gb?: number; disk_used_pct?: number; error?: string;
  };
};

export type IngestSensor = {
  sensor: string;
  frames?: number;
  first?: string | null;
  last?: string | null;
  days?: number;
  bytes?: number;
  error?: string;
};

export type IngestStatus = {
  cache_dir: string;
  exists: boolean;
  sensors: IngestSensor[];
  recent: Array<{ sensor: string; timestamp: string; path: string; bytes: number; state: string }>;
};

export type ExportJob = {
  job_id: string;
  run_id: string;
  format: "nc" | "png";
  state: "queued" | "running" | "done" | "failed";
  done: number;
  total: number;
  created_at: string;
  error: string | null;
  filename: string | null;
};

const enc = encodeURIComponent;

/** A raw field, or null when the frame has none (e.g. no truth for an observed frame). */
async function getField(url: string, signal?: AbortSignal): Promise<Field | null> {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    return parseField(await response.arrayBuffer(), response.headers.get("X-Field-Shape"));
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    return null;
  }
}

async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    return null;
  }
}

export const api = {
  health: () => getJSON<Health>("/api/health"),
  /** Full service health: request stats, export queue, GPU and host. */
  modelHealth: () => getJSON<Health>("/api/health/model"),
  runs: () => getJSON<RunSummary[]>("/api/runs"),
  manifest: (runId: string) => getJSON<Manifest>(`/api/runs/${enc(runId)}`),
  /** `head_to_head` is present only in reports made since the breakdown existed. */
  report: (runId: string) =>
    getJSON<{ summary?: ReportSummary; head_to_head?: unknown }>(`/api/runs/${enc(runId)}/report`),
  headToHead: (runId: string) => getJSON<HeadToHead>(`/api/runs/${enc(runId)}/head-to-head`),
  frameMetadata: (runId: string, index: number, signal?: AbortSignal) =>
    getJSON<FrameMetadata>(`/api/runs/${enc(runId)}/frames/${index}/metadata`, signal),
  frameUrl: (runId: string, index: number) => `/api/runs/${enc(runId)}/frames/${index}.png`,
  referenceUrl: (runId: string, index: number, kind: "truth" | "farneback") =>
    `/api/runs/${enc(runId)}/frames/${index}/${kind}.png`,
  field: (runId: string, index: number, kind: FieldKind, signal?: AbortSignal) =>
    getField(`/api/runs/${enc(runId)}/frames/${index}/field/${kind}`, signal),
  validation: (runId: string) => getJSON<Validation>(`/api/runs/${enc(runId)}/validation`),
  ingestStatus: () => getJSON<IngestStatus>("/api/ingest/status"),
  amv: (runId: string, index: number) =>
    getJSON<AmvReport>(`/api/runs/${enc(runId)}/frames/${index}/amv`),
  frameDownloadUrl: (runId: string, index: number) =>
    `/api/runs/${enc(runId)}/frames/${index}/download.nc`,
  animationUrl: (runId: string, kind: "original" | "interpolated", ext: "gif" | "webp") =>
    `/api/runs/${enc(runId)}/animations/${kind}.${ext}`,
  startExport: async (runId: string, body: { format: string; start: number; end: number }) => {
    try {
      const response = await fetch(`/api/runs/${enc(runId)}/exports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) return null;
      return (await response.json()) as ExportJob;
    } catch {
      return null;
    }
  },
  exportStatus: (jobId: string) => getJSON<ExportJob>(`/api/exports/${enc(jobId)}`),
  exportDownloadUrl: (jobId: string) => `/api/exports/${enc(jobId)}/download`,
  downloadUrl: (runId: string) => `/api/runs/${enc(runId)}/download`,
};
