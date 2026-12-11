# Backend integration guide

For the developer who owns the SatTSR backend and model. This frontend was built and tested **without access to a real SatTSR
run**. It runs on a labelled demo scene unless a backend answers. This document lists every request the frontend makes, what it
expects back, how it reacts when that is missing, and which parts have been checked against real backend code.

Nothing here changes the backend. Where the backend and this frontend disagree, **the backend is right** and the frontend
(`src/api/types.ts`, `src/api/live.ts`) is what should change.

> **Integration with the real model and backend is unverified.** This frontend has never been connected to the team's
> backend, a real SatTSR run or real satellite data. "Live" checks mean the repository's own FastAPI app serving a small
> fixture with invented pixels. Treat the first connection to real data as a test, not a deployment.

### Minimum requirements for a backend

1. `GET /api/health` answers `{"status": "ok"}`, also while a heavy request is running (3.1).
2. `GET /api/runs` lists at least one run; each run has a manifest with correct per-frame `synthetic` flags (3.2, 3.3).
3. Frame PNGs, per-frame metadata and float32 fields as in 3.4 to 3.6. Holdout runs also serve validation and references.
4. Served from the **same origin** as this build, or behind a proxy that makes it so (section 1).
5. No authentication in front of `/api`, or add it in `live.ts` (section 7).

### Environment variables

| Variable | Read | Default | Purpose |
|---|---|---|---|
| `SATTSR_API_URL` | when `npm run dev` / `npm run preview` starts | `http://localhost:8000` | Where the dev and preview servers forward `/api`. Not used by a deployed build. |
| `VITE_API_BASE` | at **build** time | empty (same origin) | A backend on another origin. Not fully supported today (section 1, option 4). |
| `VITE_REQUEST_TIMEOUT_MS` | at **build** time | `60000` | Limit for one run or frame request (3.5). |

A same-origin deployment needs none of them.

## 0. How to read the status tags

| Tag | Meaning |
|---|---|
| **[T]** | The backend's own test suite covers this route (`tests/web/test_app.py`; 48 tests, all passed when run for this review). |
| **[L]** | Exercised end to end by this frontend's live browser checks against the **real FastAPI app** (`web.app.create_app`) serving a small fixture built with the backend's own writers (`scripts/make_live_fixture.py`). 27 checks, all passed. The fixture's pixel values are invented; this proves shapes and plumbing, not model quality. |
| **[C]** | The contract was read from backend source (`web/app.py`, `src/sattsr/...`) but not exercised live. |
| **[A]** | An assumption inferred from existing code that **needs your confirmation**. Collected again in section 7. |

## 1. Connecting the frontend

### How the frontend chooses a data source

On page load (`src/api/boot.ts`): `GET /api/health` with a 1.5 s timeout and, if that gets no `status: "ok"`, once more with 4 s. Then `GET /api/runs`.

| Situation | Result |
|---|---|
| Health ok **and** at least one run | **LIVE**. Banner `LIVE · SatTSR backend reachable`: it reports the health check only, and a failed request is reported where its data would be. |
| Health ok, zero runs | Demo, banner adds `backend reachable, but it has no runs yet`. |
| Health fails or times out twice | Demo (no message; this is the normal offline case). |
| `?source=live` and the backend errors | Demo, banner adds `backend error (<url> → <status>)`. **[L]** (tested with the proxy pointed at a closed port) |
| `?source=demo` | Demo, always. |

Demo mode is always labelled (banner, Research demo strip, inspector notes, exported PNG strip). It never mixes with live data:
a page is one source or the other.

### Where "/api" points

Every URL goes through `apiUrl()` in `src/api/base.ts`. Options, best first:

1. **Serve this build from the backend (recommended).** `web.app.create_app(...)` already mounts a static directory at `/` last, so `/api/*` and
   the UI share an origin: no CORS, no proxy. Build with `npm run build`, then either copy `dist/` over `web/static/` or call
   `create_app(runs_dir, static_dir=Path("frontend-v2/dist"))`. The app uses query-string routing (`?view=research&s=metrics`), so no
   server-side route fallback is needed. **[C]** (the mount exists; this exact deployment has not been run)
2. **Reverse proxy** (nginx, Caddy, ...): serve `dist/` and forward `/api` to uvicorn. Same-origin, no code change.
3. **Dev / preview proxy**: `SATTSR_API_URL=http://127.0.0.1:8000 npm run dev` (or `npm run preview`). Use `127.0.0.1`, not `localhost`: on
   Windows `localhost` can resolve to IPv6 and miss an IPv4-only uvicorn.
4. **Different origin**: `VITE_API_BASE=https://host:port npm run build`. Fixed at build time. **The backend currently sends no CORS headers**
   (it only sets `Access-Control-Expose-Headers` on `/field`), so the browser blocks every request. This was reproduced: the page falls back to
   the demo with `backend error (failed to fetch)`. To use this option the backend needs CORS middleware allowing the frontend's origin and
   `GET, POST`. **Even then, option 4 is not fully supported today**: the Console draws frame PNGs onto a canvas and its "Save view as PNG"
   reads the canvas back, which browsers forbid for cross-origin images loaded without `crossOrigin="anonymous"`. `loadImage()` in
   `src/api/live.ts` does not set it, and the backend would also need to send CORS headers on the image routes. Same-origin (options 1 to 3) is the supported route.

No authentication is used or assumed. Requests are plain `fetch`/`<img>`/`<a download>`; cookies and auth headers are not sent.

## 2. Conventions the frontend relies on

| Topic | Convention | Status |
|---|---|---|
| Run id | Used verbatim, `encodeURIComponent`-encoded. The backend restricts ids (`_safe_run_dir`). | [T] |
| Frame index | Integer position in the run product, 0-based. Same index in manifest `frames[i].index`, `/frames/{i}...`, and `validation.frames[].index`. PNG files are zero-padded server-side (`{i:03d}.png`). | [C] |
| Time | ISO-8601 with timezone. Parsed with `Date.parse`; displayed as UTC (`HH:MMZ`). Offsets other than UTC are fine; a naive timestamp (no `Z`/offset) would be read as local time and shown wrong. | [A] |
| Temperature | Kelvin. `NaN` (binary) or absence means no data. | [C] |
| Provenance | `frames[i].synthetic: bool`. This flag drives the cyan/amber/green provenance system, so it must be right. | [C] |
| Grid orientation | **Row 0 is north.** Pixel `(x, y)` maps to `lon = minLon + (x+½)·Δlon`, `lat = maxLat − (y+½)·Δlat`. Confirmed on the fixture grid (`TargetGrid`): the Console readout for pixel (93, 100) of a 10–20°N, 70–82°E grid at 0.05° showed 14.98°, 74.67°, which is the expected value. | [L] for `TargetGrid`; [A] for real INSAT/GOES grids |
| Same grid | The frame PNG, `/field/{kind}` arrays, truth and Farnebäck references all share one `rows × cols` shape. The frontend throws `fields differ in shape` if two it subtracts differ. | [A] |
| Colour of PNGs | The backend renders frames with the IR table in `src/sattsr/viz/colormap.py` (180–310 K, no-data RGB 20,20,30). The frontend's colour bar and its own colourised layers use a copy of exactly that table. A unit test (`domain.test.ts`) fails if the two drift. | [C] + unit-tested |
| JSON numbers | `null` is accepted for missing metrics. `NaN`/`Infinity` are not valid JSON; the backend already sanitises them. | [C] |

## 3. Endpoints used

Base path `/api`. "Used by" names the part of the UI. **Unless stated, a non-2xx response is treated as "this run does not have it"**
and the UI shows a designed unavailable state; it never invents the data.

### 3.1 `GET /api/health` **[T][L]**
- Response: `{"status": "ok", "version": "<string>"}`. Required: `status === "ok"`.
- Used by: source selection, and the backend status shown by the Console and Research (`src/api/health.ts`, one monitor for both). While a view is
  live it is requested **about every 10 s** (4 s timeout), never twice at once, and not while the tab is hidden. A failed run or frame load brings the next
  check forward (no sooner than 1.5 s after the last one).
- **One failed check changes nothing.** A second consecutive one, 2 s later, replaces the LIVE badge with `Backend not responding`; checks then run every
  5 s and **one** success restores LIVE. So an outage shows after roughly 2 to 20 s, longer if the health request itself hangs rather than being refused.
- Frame, field and metadata failures never change this status by themselves. They are shown where the missing item would have been.
- Worth confirming on the real backend: `/api/health` should keep answering while it is busy with a heavy request.

### 3.2 `GET /api/runs` **[T][L]**
- Response: array of run summaries.
  ```jsonc
  { "run_id": "string", "sensor": "string", "created_at": "ISO", "factor": 2,
    "n_original": 5, "n_synthetic": 4,
    "input_cadence_minutes": 30.0, "output_cadence_minutes": 15.0,
    "has_report": false, "has_charts": false, "has_validation": true, "has_variance": true }
  ```
- Required by the frontend: `run_id, sensor, created_at, factor, n_original, n_synthetic, input_cadence_minutes, output_cadence_minutes`.
  `has_report` is used (Research does not request `/report` or `/head-to-head` when it is false). `has_validation`, `has_variance` are used for
  Research's default run choice. `has_charts` is ignored.
- Order: the Console shows runs in the order received; Research prefers the run with validation + variance + report.
- Empty array → demo fallback (see 1).

### 3.3 `GET /api/runs/{run_id}` (manifest) **[T][L]**
```jsonc
{ "run_id": "...", "sensor": "...", "created_at": "ISO",
  "input_cadence_minutes": 30.0, "output_cadence_minutes": 15.0, "factor": 2,
  "n_original": 5, "n_synthetic": 4,
  "frames": [ { "index": 0, "timestamp": "ISO", "synthetic": false }, ... ],
  "checkpoint": "string", "model_version": "string",
  "holdout": true, "has_variance": true }
```
- Required: everything above except `holdout`/`has_variance`, which default to `false` when absent. Extra fields (`output_nc`, `validation_nc`) are ignored.
- `holdout` decides whether Compare, Error and Research metrics are attempted; `has_variance` decides whether Uncertainty and Calibration are.
- `frames` must be in time order and contain every frame (`n_original + n_synthetic`). The timeline positions frames by timestamp.

### 3.4 `GET /api/runs/{run_id}/frames/{i}.png` **[T][L]**
- The model/observation frame as a colour PNG (see section 2). Loaded through an `<img>` element, so it must be same-origin or CORS-enabled for pixel use.
- 404 or any failure → in the single-picture views the Console shows no picture for that frame, only which frame failed, why, and a Retry button.
  Playback stops there rather than skipping it. In Compare, see section 4.

### 3.5 `GET /api/runs/{run_id}/frames/{i}/metadata` **[T][L]**
```jsonc
{ "run_id": "...", "sensor": "...", "index": 3, "timestamp": "ISO", "synthetic": true,
  "bbox": [minLon, minLat, maxLon, maxLat],      // outer cell edges
  "coverage_pct": 99.5, "nan_count": 351, "pixel_count": 64512,
  "cloud_class": "clear|stratiform|convective|cyclonic|null",
  "cloud_class_basis": "observed|bracketing_observations|insufficient_observations",
  "cloud_class_frames": [2, 4],
  "subsatellite_lon": 82.0 }                      // number or null; not displayed
```
- The frontend **never recomputes** cloud class; it shows what is sent and explains the basis. For synthetic frames the basis must be
  `bracketing_observations` (classified from the two real frames, never from synthetic pixels).
- Note for deployment: the first call per frame runs optical flow. On the test machine it took about 1.6 s. The frontend calls it once per frame and caches it, one
  request at a time (during playback, also one frame ahead).
- **Timeouts:** the run list, manifest, metadata, frame images, fields and validation each give up after **60 s** (`src/api/timeout.ts`). The request is
  cancelled, the message says it timed out, and Retry asks again. A timeout is reported as one slow request, not as an outage, unless health checks
  fail too. **The 60 s is not measured against a real backend**; it is a deliberately generous default. Change it at build time, in milliseconds
  (1000 to 600000; anything else is ignored): `VITE_REQUEST_TIMEOUT_MS=120000 npm run build`.
- Not covered by this limit: report, head-to-head, AMV, health/model, ingest and export requests (as before, the browser's own limit applies).
- At most two frame loads run at once, so if two requests hang, a newly selected frame is not requested until one of them gives up. A lower limit
  shortens that wait.

### 3.6 `GET /api/runs/{run_id}/frames/{i}/field/{kind}` , `kind ∈ model | variance | truth | farneback` **[T][L]**
- Body: **raw little-endian float32, row-major, Kelvin, NaN = no data**, `Content-Type: application/octet-stream`.
- Required header: `X-Field-Shape: "<rows>,<cols>"`. Optional: `X-Field-Units: K`. `Content-Encoding: gzip` is handled by the browser.
- Size: about 3.9 MB raw for a full GOES grid (the backend gzips when accepted). Several are fetched per frame in Compare/Error (3 fields). **[A]** latency and memory on real grids are unmeasured.
- 404 → `null` (field not available). `model` always expected. `variance` only for variance-head runs and synthetic frames. `truth`/`farneback` only for holdout runs and frames with truth.
- `variance` is σ² (K²). The frontend takes the square root to draw σ in kelvin, which matches the backend's own use (`reliability_bins` is fed `np.sqrt(variance)`). **[C]**
- Where used: pixel readout, MAE/RMSE/bias, error map, uncertainty map, Research error analysis, per-frame mean σ.

### 3.7 `GET /api/runs/{run_id}/frames/{i}/{truth|farneback}.png` **[T][L]**
- Rendered references for Compare. 404 when the run is not a holdout run or the frame has no truth. The Console checks availability first from the validation file, so a 404 is not expected in normal use.

### 3.8 `GET /api/runs/{run_id}/validation` **[T][L]**
```jsonc
{ "factor": 2, "native_cadence_minutes": 30.0,
  "frames": [ { "index": 1, "t": 0.5, "truth_timestamp": "ISO", "bracket": [0, 2],
                "model":     { "mse": 4.1, "mae": 1.4, "rmse": 2.0, "psnr": 30.1, "ssim": 0.91, "fsim": 0.88 },
                "farneback": { "...same keys..." } } ],
  "reliability": [ { "predicted": 1.3, "observed": 1.6, "n": 12000 } ] }   // present only for variance-head runs
```
- 404 → not a holdout run. Only requested when manifest `holdout` is true.
- Metric keys in use: `mae, rmse, mse, psnr, ssim, fsim` (any may be `null`). **There is no per-frame `bias` in this file**; the UI computes bias from fields on the Error page and marks Bias "not reported" elsewhere. Add `bias` here and it is picked up automatically.
- `reliability`: `observed` is the **RMS** error of an equal-count σ bin (not mean |error|); the Calibration page explains this and reads `ratio = observed / predicted`.
- The frontend uses only frames listed here as "has held-out truth".

### 3.9 `GET /api/runs/{run_id}/report` **[T][L]** (the `report.json` written by `sattsr evaluate`)
- Fields used: `created_at`, `notes`, `metric_definitions` (`unit`, `better`, `definition`), `category_disclaimer`, `summary.{n_samples, methods, counts, overall, by_category}`,
  `head_to_head`, `head_to_head_by_metric`. Others (`config`, `samples`, `by_cooling`) are typed but not displayed.
- Only requested when run summary `has_report` is true. 404 → "not produced" state.
- Verified live with a report written by the backend's own `write_report` (fabricated scores).
- **[A]** `samples` can be thousands of entries; the frontend does not need it. Serving a trimmed copy would be faster, but nothing depends on it.

### 3.10 `GET /api/runs/{run_id}/head-to-head` **[T][L]**
```jsonc
{ "metric": "psnr", "pooled_margin_vs_farneback": 3.6, "pooled_beats_farneback": true, "categories_won": ["clear"],
  "by_category": { "clear": { "n": 2, "metric": "psnr", "model": 30, "farneback": 26, "linear": 24,
                              "margin_vs_farneback": 4.0, "beats_farneback": true } },
  "by_metric": { "psnr": { ...same shape... }, "ssim": {...}, "mse": {...}, "fsim": {...} } }
```
- Sign convention (the backend's): **positive margin = the model is better**, whichever way the metric runs. The UI relies on this and also shows the backend's own default verdict metric (`metric`, PSNR in the current writer) next to the others.
- 404 (report predates the breakdown) → unavailable state. Only requested when `has_report`.
- Categories shown: `clear, stratiform, convective, cyclonic`; missing ones render as "no samples". Counts under 5 are flagged as anecdotal.

### 3.11 `GET /api/runs/{run_id}/frames/{i}/amv` **[T][L partial]**
- Response: `{ index, timestamp, bracket:[l,r], step_px, reference:{source,product,count,winds[],note}, sets:[{label,count,mean_speed,comparison,winds[]}] }`. Wind vector: `{lat, lon, u, v, speed, direction}`; `direction` is the bearing the wind comes **from**.
- `sets[].label` ∈ `observed | model | truth`; `comparison` is `{}` or `{matched, derived, reference, speed_bias, speed_mae, direction_mae, vector_rmse, radius_km}`.
- 404 or 400 (no such frame, observed frame, no product) → "no motion product for this frame". Nothing is drawn.
- The live check confirms Research shows vectors **or** a stated reason, never blank. **[A]** the exact vector rendering against a real `amv` payload (with a NOAA DMW reference present) has not been seen: the fixture has no DMW granule. First call per frame can take seconds; the frontend has no timeout on it.
- The UI calls this "image motion", not wind, and never claims wind accuracy unless `comparison` is present.

### 3.12 `GET /api/health/model` **[T][L]** and `GET /api/ingest/status` **[T][L]**
- Used only by Research → Monitoring. Any failure → "not answering" state. Fields used: `version, queue_depth, gpu.{available,name,used_pct,reason}, uptime_seconds, requests, errors, error_rate, latency_ms.{p50,p95}, host.{cpu_percent,ram_used_pct,disk_free_gb}`; ingest: `exists, cache_dir, sensors[].{sensor,frames,first,last,days}`.
- Polled every 5 s while the Monitoring page is open.

### 3.13 Exports **[T][L partial]**
| Request | Notes |
|---|---|
| `POST /api/runs/{id}/exports` body `{"format": "nc"|"png", "start": int, "end": int}` | Returns the job: `{job_id, run_id, format, state, done, total, created_at, error, filename}`. 400 shows the backend's `detail` text. The frontend only sends `"nc"` (3.16). |
| `GET /api/exports?run_id={id}` | List of jobs, polled every 2 s on the Reports page. `state` ∈ `queued|running|done|failed`. |
| `GET /api/exports/{job_id}/download` | Offered only when `state === "done"` and `filename` is set. 409 while not done. |
- The live checks confirm the form is present and the list endpoint answers; **a full queue → download cycle was not run** (it needs a real long export). **[A]**

### 3.14 Downloads **[T][L partial]**
- `GET /api/runs/{id}/download` (whole product, NetCDF), `GET /api/runs/{id}/frames/{i}/download.nc` (one frame), plus `/report` and `/validation` JSON as links. All are plain `<a download>` links, offered only where the corresponding file exists (`has_report`, `has_validation`).
- Link presence is checked live; the bytes of the downloads were not inspected.

### 3.15 `GET /api/runs/{run_id}/animations/original.webp` **[C]**
- Observed frames only, from the Console's Export panel. A 404 is shown as "no rendered frames". Saved as `sattsr_<run>_observed-only.webp`.
- The file has no provenance strip; the panel says so. `interpolated.webp` is **not requested** (3.16).

### 3.16 Export limitations: what is switched off, and what would switch it on

| Export | State | Why |
|---|---|---|
| Console "Save as PNG" (frame, comparison, error, uncertainty) | On | The frontend burns view, run, frame, time, predictors and colour scale into the image. |
| NetCDF (frame, run, batch) | On | The product carries a `synthetic` flag per frame. |
| Observed-frames animation | On | Contains no synthetic frame. |
| All-frames animation (`interpolated.webp`) | **Off** | `animated_webp` joins the plain `frames/NNN.png` files, so synthetic frames are not marked inside the file. |
| Batch PNG export (`format: "png"`) | **Off** (a finished PNG job is listed without a download) | The zip holds the same unlabelled PNGs, synthetic ones included. |

To switch the last two on, the backend has to write the provenance (observed or synthetic, run, time, model) **into the
pictures**, for example as a burned-in strip. Then set `blocked: false` in `src/console/ExportPanel.tsx`, remove `disabled`
from the PNG option and restore its download link in `src/research/sections/Reports.tsx`, and update `scripts/inspector_checks.py`.
This only limits what the frontend offers: the backend routes themselves still serve these files.

Evidence summary (JSON) and Print / save as PDF are made in the browser from the page and say DEMO when they are.

### 3.17 Not used by this frontend
`GET /api/runs/{id}/animations/{kind}.gif`, `GET /api/runs/{id}/charts/{name}.svg`, `GET /api/exports/{job_id}`. They are fine to keep; nothing breaks if they change.

## 4. What the UI does when something is missing

| Missing | UI behaviour |
|---|---|
| Backend unreachable | Demo, labelled; `backend error (...)` if live was requested. **[L]** |
| No holdout (`holdout:false`) | Compare/Error blocked with the reason; Research Performance, Head-to-head, Error analysis show "No metric … withheld observation". **[L]** |
| No variance (`has_variance:false`) | Uncertainty blocked with reason; Calibration shows what is required and an axes-only ghost, no points. **[L]** |
| Observed frame selected | Compare/Error/Uncertainty blocked ("Observed frames carry no model uncertainty", …). **[L]** |
| No `report.json` | Category verdict shows how to produce it; no `/report` request is made. **[L]** |
| No DMW/AMV | Motion explains the reference is missing; no winds are scored. |
| No Motion in the Console | The Console's Motion mode is intentionally "Not built yet" (Research has motion analysis). |
| Individual field 404 | The affected layer or number shows `—`/message; other parts keep working. |
| One Compare layer (truth, model or baseline) fails | Its pane is blank with its own notice and Retry; the others stay. Its number reads `unavailable`. Retry re-requests only that layer. Playback continues through such a frame. If all three fail, the frame is failed. A request that hangs rather than fails delays the whole comparison until its timeout. |
| Run list or manifest fails | Console recovery screen: what failed, Retry, the other runs, the labelled demo. Two failed health checks are reported as a connection failure; a timeout with a healthy backend is reported as slow. |
| Slow frame | The previous picture is dimmed and named as such; its numbers are withheld; playback waits. |

## 5. Switching demo → live

No UI code changes are needed. Both sources implement `RunSource` (`src/api/source.ts`); `demo.ts` and `live.ts` are the only two files that
know where data comes from. Start the backend, then either use the dev proxy or a same-origin deployment (section 1). `?source=demo` /
`?source=live` force one. The 27 live browser checks are the regression suite for the contract (section 8).

## 6. Adding or changing an endpoint

1. Add the response type to `src/api/types.ts` (mirror the backend, with a source-file comment).
2. Add the method to the `RunSource` interface (`source.ts`), implement it in `live.ts` (through `apiUrl()`), and either implement it in `demo.ts` or return `null`.
3. A section that needs it should handle `null`/error with the `Unavailable` component (`src/research/ui.tsx`) and say what would make it available.
4. Add a live check in `scripts/browser_checks.py` (`live()` or `live_research()`), and extend `scripts/make_live_fixture.py` if the fixture needs new data.

## 7. Assumptions that still need confirmation

1. **Grid orientation for real sensors**: row 0 = north, rows descending in latitude, for INSAT and GOES grids as for `TargetGrid`.
2. **`variance` units**: K², from reading the backend code; worth a one-line confirmation against a real run.
3. **Latency and memory on real grids**: `/field` (about 3.9 MB each, up to three per frame), `/metadata` (optical flow on first request), `/amv` (seconds, no frontend timeout).
4. **Timestamps carry a timezone** (UTC). A naive timestamp would be displayed as if local time.
5. **Same shape** for all fields of a frame, and equal to the PNG's size.
6. **CORS**: not configured. Needed only for option 4 in section 1.
7. **Authentication**: none assumed. If the backend is put behind auth, `fetch`/`<img>`/`<a download>` calls would need credentials added in one place (`live.ts`).
8. **`bias`** in `validation.json` frames would improve the Performance page (currently "not reported").
9. **An AMV payload with a real NOAA reference** and a **full export cycle** have not been seen by the frontend.
10. The `/report` `samples` array is not needed by the UI; trimming it would speed up the page on large reports.

## 8. How this was verified (commands that were actually run)

Environment: Node 24, a separate Python venv with the backend's dependencies (torch CPU, xarray, FastAPI), nothing installed into the repo.

```bash
# 1. The backend's own web tests, unchanged:
PYTHONPATH="src;." python -m pytest tests/web/test_app.py -p no:cacheprovider        # 48 passed

# 2. A real run directory built with the backend's own writers (+ a report written by write_report):
PYTHONPATH="../src;.." python scripts/make_live_fixture.py /tmp/live_runs

# 3. The real FastAPI app serving it, and a preview of this build proxying /api to it:
python -c "import uvicorn; from web.app import create_app; uvicorn.run(create_app('/tmp/live_runs'), host='127.0.0.1', port=8000)"
SATTSR_API_URL=http://127.0.0.1:8000 npx vite preview --port 5191 --host 127.0.0.1

# 4. The frontend's live checks (12 Console + 15 Research):
BASE_URL=http://127.0.0.1:5191/ python scripts/browser_checks.py live                 # 27 passed

# 5. Backend unreachable:
SATTSR_API_URL=http://127.0.0.1:9 npx vite preview --port 5192 --host 127.0.0.1       # then:
BASE_URL=http://127.0.0.1:5192/ python scripts/browser_checks.py down                 # 5 passed
```
On Windows, `PYTHONPATH` entries are separated by `;`, and `python3` is `python`.
