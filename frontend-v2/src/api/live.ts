import { apiUrl } from "./base";
import { REQUEST_TIMEOUT_MS } from "./timeout";
import { parseField, type Field } from "../domain/field";
import { Cache, type Pic, type PicKind, type RunSource } from "./source";
import type { AmvReport, ExportJob, WindComparison, FieldKind, FrameMetadata, HeadToHead, IngestStatus, Manifest, ModelHealth, Report, RunSummary, Validation } from "./types";
import type { MotionData } from "./source";

/** `timeout`: this request got no answer in time. `network`: no connection at all. `http`: the backend (or a proxy) answered. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public kind: "http" | "timeout" | "network" = "http") { super(message); }
}

/** JSON, or null on 404 (the backend's way of saying "this run has none"). */
async function maybeJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  const r = await fetch(url, init);
  if (r.status === 404) return null;
  if (!r.ok) throw new ApiError(r.status, `${url} → ${r.status}`);
  return r.json() as Promise<T>;
}

const timedOut = (url: string) => new ApiError(0, `${url} → timed out: no answer within ${REQUEST_TIMEOUT_MS / 1000} s`, "timeout");

/**
 * One request that cannot hang forever. The limit covers the body as well as the headers, the request is cancelled
 * when it is reached, and the error says whether it was the wait or the network that failed.
 */
async function timed<T>(url: string, read: (r: Response) => Promise<T>): Promise<T> {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    return await read(await fetch(url, { signal }));
  } catch (e) {
    if (signal.aborted) throw timedOut(url);
    if (e instanceof TypeError) throw new ApiError(0, `${url} → no connection`, "network");
    throw e;
  }
}

const getJson = <T,>(url: string): Promise<T> =>
  timed(url, async (r) => {
    if (!r.ok) throw new ApiError(r.status, `${url} → ${r.status}`);
    return r.json() as Promise<T>;
  });

/** True when a backend answers /api/health through the dev proxy. */
export async function backendReachable(timeoutMs = 1500): Promise<boolean> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(apiUrl("/api/health"), { signal: ctl.signal });
      if (!r.ok) return false;
      return (await r.json())?.status === "ok";
    } finally { clearTimeout(timer); }
  } catch { return false; }
}

const enc = encodeURIComponent;

export function liveSource(): RunSource {
  const pics = new Cache<Pic>(40);
  const fields = new Cache<Field | null>(12);
  const meta = new Cache<FrameMetadata>(200);

  const loadImage = (url: string) =>
    new Promise<Pic>((resolve, reject) => {
      const img = new Image();
      const timer = setTimeout(() => { img.onload = img.onerror = null; img.src = ""; reject(timedOut(url)); }, REQUEST_TIMEOUT_MS);
      img.onload = () => { clearTimeout(timer); img.decode().catch(() => undefined).then(() => resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight })); };
      img.onerror = () => { clearTimeout(timer); reject(new ApiError(404, `${url} unavailable`)); };
      img.src = url;
    });

  return {
    kind: "live",
    banner: "LIVE · SatTSR backend reachable", // the health check only: each request can still fail
    modelName: "SatTSR model",
    baselineName: "Farnebäck flow",
    runs: () => getJson<RunSummary[]>(apiUrl("/api/runs")),
    manifest: (id) => getJson<Manifest>(apiUrl(`/api/runs/${enc(id)}`)),
    metadata: (id, i) => meta.get(`${id}/${i}`, () => getJson<FrameMetadata>(apiUrl(`/api/runs/${enc(id)}/frames/${i}/metadata`))),
    picture: (id, i, kind: PicKind) =>
      pics.get(`${id}/${i}/${kind}`, () =>
        loadImage(kind === "model" ? apiUrl(`/api/runs/${enc(id)}/frames/${i}.png`) : apiUrl(`/api/runs/${enc(id)}/frames/${i}/${kind}.png`))),
    field: (id, i, kind: FieldKind) =>
      fields.get(`${id}/${i}/${kind}`, () =>
        timed(apiUrl(`/api/runs/${enc(id)}/frames/${i}/field/${kind}`), async (r) => {
          if (r.status === 404) return null;
          if (!r.ok) throw new ApiError(r.status, `field ${kind} → ${r.status}`);
          return parseField(await r.arrayBuffer(), r.headers.get("X-Field-Shape"));
        })),
    validation: (id) =>
      timed(apiUrl(`/api/runs/${enc(id)}/validation`), async (r) => {
        if (r.status === 404) return null;
        if (!r.ok) throw new ApiError(r.status, `validation → ${r.status}`);
        return r.json() as Promise<Validation>;
      }),
    report: (id) => maybeJson<Report>(apiUrl(`/api/runs/${enc(id)}/report`)),
    headToHead: (id) => maybeJson<HeadToHead>(apiUrl(`/api/runs/${enc(id)}/head-to-head`)),
    motion: async (id, i) => {
      const r = await fetch(apiUrl(`/api/runs/${enc(id)}/frames/${i}/amv`));
      if (r.status === 404 || r.status === 400) return null; // observed frame, missing product, or no such frame
      if (!r.ok) throw new ApiError(r.status, `amv → ${r.status}`);
      return amvToMotion(await r.json() as AmvReport);
    },
    modelHealth: () => maybeJson<ModelHealth>(apiUrl("/api/health/model")).catch(() => null),
    ingest: () => maybeJson<IngestStatus>(apiUrl("/api/ingest/status")).catch(() => null),
    exports: (id) => maybeJson<ExportJob[]>(apiUrl(`/api/exports?run_id=${enc(id)}`)).catch(() => null),
    startExport: async (id, format, start, end) => {
      const r = await fetch(apiUrl(`/api/runs/${enc(id)}/exports`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ format, start, end }) });
      if (!r.ok) throw new ApiError(r.status, (await r.json().catch(() => null))?.detail ?? `export → ${r.status}`);
      return r.json() as Promise<ExportJob>;
    },
    downloads: (id, has) => [
      { label: "Run product (NetCDF)", href: apiUrl(`/api/runs/${enc(id)}/download`), detail: "Every frame with its provenance flag, as written by the backend." },
      ...(has.report ? [{ label: "Evaluation report (JSON)", href: apiUrl(`/api/runs/${enc(id)}/report`), detail: "report.json from sattsr evaluate, including per-sample metrics." }] : []),
      ...(has.validation ? [{ label: "Holdout validation (JSON)", href: apiUrl(`/api/runs/${enc(id)}/validation`), detail: "Per-frame metrics against held-out truth, and reliability bins." }] : []),
    ],
  };
}

/** The backend's AMV report in the shape the Research view draws. Vectors are only what the backend sent. */
export function amvToMotion(a: AmvReport): MotionData {
  const role = (l: string): "observed" | "model" | "truth" => (l === "model" ? "model" : l === "truth" ? "truth" : "observed");
  return {
    method: "Farnebäck optical flow (backend), converted to m/s on the run grid",
    bracket: a.bracket, dtSeconds: null,
    sets: a.sets.map((s) => ({
      label: s.label, role: role(s.label), vectors: s.winds ?? [],
      comparison: s.comparison && "matched" in s.comparison ? (s.comparison as WindComparison) : null,
    })),
    reference: { product: a.reference.product, count: a.reference.count, vectors: a.reference.winds, note: a.reference.note },
    notes: [`Tracked every ${a.step_px} px between frames ${a.bracket[0]} and ${a.bracket[1]}.`],
  };
}
