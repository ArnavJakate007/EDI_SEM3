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
  output_nc: string;
  frames: ManifestFrame[];
  checkpoint: string;
  model_version: string;
  /** Holdout run: skipped observations are ground truth for the synthetic frames. */
  holdout?: boolean;
  validation_nc?: string | null;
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

export type Validation = { factor: number; native_cadence_minutes: number; frames: ValidationFrame[] };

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

export type Health = { status: string; version: string };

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
  runs: () => getJSON<RunSummary[]>("/api/runs"),
  manifest: (runId: string) => getJSON<Manifest>(`/api/runs/${enc(runId)}`),
  report: (runId: string) => getJSON<{ summary?: ReportSummary }>(`/api/runs/${enc(runId)}/report`),
  headToHead: (runId: string) => getJSON<HeadToHead>(`/api/runs/${enc(runId)}/head-to-head`),
  frameMetadata: (runId: string, index: number, signal?: AbortSignal) =>
    getJSON<FrameMetadata>(`/api/runs/${enc(runId)}/frames/${index}/metadata`, signal),
  frameUrl: (runId: string, index: number) => `/api/runs/${enc(runId)}/frames/${index}.png`,
  referenceUrl: (runId: string, index: number, kind: "truth" | "farneback") =>
    `/api/runs/${enc(runId)}/frames/${index}/${kind}.png`,
  field: (runId: string, index: number, kind: FieldKind, signal?: AbortSignal) =>
    getField(`/api/runs/${enc(runId)}/frames/${index}/field/${kind}`, signal),
  validation: (runId: string) => getJSON<Validation>(`/api/runs/${enc(runId)}/validation`),
  downloadUrl: (runId: string) => `/api/runs/${enc(runId)}/download`,
};
