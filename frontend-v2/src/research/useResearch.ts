import { useEffect, useMemo, useState } from "react";
import type { RunSource } from "../api/source";
import type { FrameMetadata, HeadToHead, Manifest, Report, RunSummary, Validation } from "../api/types";
import { frameRows, type FrameRow } from "../domain/metrics";

export type Load<T> = { state: "loading" } | { state: "ready"; value: T } | { state: "none" } | { state: "error"; message: string };

export type ResearchCtx = {
  source: RunSource;
  runs: RunSummary[];
  run: RunSummary;
  manifest: Manifest;
  validation: Load<Validation>;
  report: Load<Report>;
  h2h: Load<HeadToHead>;
  /** Metadata of a representative frame (extent, coverage). */
  meta: FrameMetadata | null;
  /** Grid size in pixels, from a model field of that frame. */
  grid: { w: number; h: number } | null;
  rows: FrameRow[];
  /** Frame index the sections share (URL ?f=). */
  selected: number | null;
  select: (i: number) => void;
  demo: boolean;
};

const settle = <T,>(p: Promise<T | null>, set: (l: Load<T>) => void, alive: () => boolean) => {
  set({ state: "loading" });
  p.then((v) => alive() && set(v === null ? { state: "none" } : { state: "ready", value: v }))
    .catch((e) => alive() && set({ state: "error", message: e instanceof Error ? e.message : String(e) }));
};

/**
 * Everything the Research sections read for one run. Each part loads (and fails) on its own.
 * `hasReport` is the run list's `has_report` flag. When false there is no report.json, so asking for it (or the
 * head-to-head verdict derived from it) would be a guaranteed 404: the sections show their "not produced" state instead.
 */
export function useRunData(source: RunSource, runId: string, hasReport: boolean) {
  const [manifest, setManifest] = useState<Load<Manifest>>({ state: "loading" });
  const [validation, setValidation] = useState<Load<Validation>>({ state: "loading" });
  const [report, setReport] = useState<Load<Report>>({ state: "loading" });
  const [h2h, setH2h] = useState<Load<HeadToHead>>({ state: "loading" });
  const [meta, setMeta] = useState<FrameMetadata | null>(null);
  const [grid, setGrid] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    let live = true;
    const alive = () => live;
    setMeta(null); setGrid(null);
    settle(source.manifest(runId), setManifest, alive);
    source.manifest(runId).then((m) => {
      if (!live) return;
      // Only holdout runs have validation; asking a plain run would be a guaranteed 404.
      settle(m.holdout ? source.validation(runId).catch(() => null) : Promise.resolve(null), setValidation, alive);
      const ref = Math.max(0, m.frames.findIndex((f) => f.synthetic));
      source.metadata(runId, ref).then((x) => live && setMeta(x)).catch(() => undefined);
      source.field(runId, ref, "model").then((f) => live && f && setGrid({ w: f.width, h: f.height })).catch(() => undefined);
    }).catch(() => undefined);
    settle(hasReport ? source.report(runId) : Promise.resolve(null), setReport, alive);
    settle(hasReport ? source.headToHead(runId) : Promise.resolve(null), setH2h, alive);
    return () => { live = false; };
  }, [source, runId, hasReport]);

  const rows = useMemo(
    () => (validation.state === "ready" && manifest.state === "ready" ? frameRows(validation.value, manifest.value.frames) : []),
    [validation, manifest],
  );
  return { manifest, validation, report, h2h, meta, grid, rows };
}

/** Prefer the run with the most evidence when no run is named: validation + variance, then validation. */
export function preferredRun(runs: RunSummary[], named: string | null): RunSummary | undefined {
  return runs.find((r) => r.run_id === named)
    ?? runs.find((r) => r.has_validation && r.has_variance && r.has_report)
    ?? runs.find((r) => r.has_validation)
    ?? runs[0];
}
