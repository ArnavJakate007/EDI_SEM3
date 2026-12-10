// Response shapes of web/app.py (verified against tests/web/test_app.py and the route code).

export type CloudClass = "clear" | "stratiform" | "convective" | "cyclonic";
export type CloudBasis = "observed" | "bracketing_observations" | "insufficient_observations";
export type FieldKind = "model" | "variance" | "truth" | "farneback";
export type BBox = [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]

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
  has_validation?: boolean;
  has_variance?: boolean;
};

export type ManifestFrame = { index: number; timestamp: string; synthetic: boolean };

export type Manifest = {
  run_id: string;
  sensor: string;
  created_at: string;
  input_cadence_minutes: number;
  output_cadence_minutes: number;
  factor: number;
  n_original: number;
  n_synthetic: number;
  frames: ManifestFrame[];
  checkpoint: string;
  model_version: string;
  holdout?: boolean;
  has_variance?: boolean;
};

export type FrameMetadata = {
  run_id: string;
  sensor: string;
  index: number;
  timestamp: string;
  synthetic: boolean;
  bbox: BBox;
  coverage_pct: number;
  nan_count: number;
  pixel_count?: number;
  cloud_class: CloudClass | null;
  cloud_class_basis: CloudBasis;
  cloud_class_frames: number[];
  subsatellite_lon: number | null;
};

export type Metrics = Record<string, number | null>;
export type ValidationFrame = {
  index: number;
  t: number;
  truth_timestamp: string;
  bracket: [number, number];
  model: Metrics;
  farneback: Metrics;
};
export type Validation = {
  factor: number;
  native_cadence_minutes: number;
  frames: ValidationFrame[];
  reliability?: Array<{ predicted: number; observed: number; n: number }>;
};

// ───────── Research endpoints (web/app.py, src/sattsr/eval/report.py, eval/amv_run.py, monitor.py, infer/export.py) ─────────

/** Per-method means: `{ model: { mae: 1.2, ... }, farneback: {...}, linear: {...} }`. */
export type MethodMetrics = Record<string, Metrics>;
export type MetricDefinition = { unit: string; better: "lower" | "higher"; definition: string };

export type CategoryVerdict = {
  n: number; metric: string;
  model: number | null; farneback: number | null; linear: number | null;
  /** Signed so positive always means the model is better (eval/plots.py margin). */
  margin_vs_farneback: number | null;
  beats_farneback: boolean | null;
};
export type HeadToHeadVerdict = {
  metric: string;
  pooled_margin_vs_farneback: number | null;
  pooled_beats_farneback: boolean | null;
  categories_won: string[];
  by_category: Record<string, CategoryVerdict>;
};
/** GET /api/runs/{id}/head-to-head: the default verdict (PSNR in the backend) plus every verdict metric. */
export type HeadToHead = HeadToHeadVerdict & { by_metric?: Record<string, HeadToHeadVerdict> };

/** GET /api/runs/{id}/report (report.json written by `sattsr evaluate`). */
export type Report = {
  run_id: string;
  created_at: string;
  config?: Record<string, unknown>;
  notes?: string | null;
  metric_keys: string[];
  metric_definitions: Record<string, MetricDefinition>;
  category_disclaimer?: string;
  summary: {
    n_samples: number;
    methods: string[];
    counts: Record<string, number>;
    overall: MethodMetrics;
    by_category: Record<string, MethodMetrics>;
    by_cooling?: Record<string, MethodMetrics>;
    cooling_counts?: Record<string, number>;
  };
  head_to_head?: HeadToHeadVerdict;
  head_to_head_by_metric?: Record<string, HeadToHeadVerdict>;
  samples?: Array<{ timestamp: string; category: string; method: string; metrics: Metrics }>;
};

/** One wind / motion vector. `direction` is the bearing the motion comes FROM, degrees clockwise from north. */
export type WindVector = { lat: number; lon: number; u: number; v: number; speed: number; direction: number };
export type WindComparison = {
  matched: number; derived: number; reference: number;
  speed_bias: number | null; speed_mae: number | null; direction_mae: number | null; vector_rmse: number | null;
  radius_km: number;
};
/** GET /api/runs/{id}/frames/{i}/amv. */
export type AmvReport = {
  index: number; timestamp: string; bracket: [number, number]; step_px: number;
  reference: { source: string | null; product: string; count: number; winds: WindVector[]; note: string | null };
  sets: Array<{ label: string; count: number; mean_speed: number | null; comparison: WindComparison | Record<string, never>; winds?: WindVector[] }>;
};

/** GET /api/health/model. */
export type ModelHealth = {
  version: string; queue_depth: number;
  gpu: { available: boolean; reason?: string; name?: string; used_mb?: number; total_mb?: number; used_pct?: number };
  uptime_seconds?: number; requests?: number; errors?: number; error_rate?: number;
  latency_ms?: { p50?: number | null; p95?: number | null; max?: number | null; samples?: number };
  host?: { cpu_percent?: number; ram_used_pct?: number; rss_mb?: number; disk_free_gb?: number; disk_used_pct?: number; error?: string };
};

/** GET /api/ingest/status. */
export type IngestStatus = {
  cache_dir: string; exists: boolean;
  sensors: Array<{ sensor: string; frames?: number; first?: string | null; last?: string | null; days?: number; recent_days?: string[]; bytes?: number; error?: string }>;
  recent: Array<{ sensor: string; timestamp: string; path: string; bytes: number; state: "cached" | "missing" }>;
};

/** POST /api/runs/{id}/exports, GET /api/exports. */
export type ExportJob = {
  job_id: string; run_id: string; format: string; state: string; done: number; total: number;
  created_at: string; error: string | null; filename: string | null;
};
