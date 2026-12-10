# SatTSR frontend (v2)

A single-page web application for exploring temporally super-resolved geostationary thermal-infrared imagery. Three experiences share one design system and one data layer:

| Experience | URL | What it is |
|---|---|---|
| **Landing page** | `/?view=home` | Cinematic 3D Earth, the observation gap, how SatTSR works, capabilities, and the project's recorded evidence. |
| **Console** | `/` (default) | A workstation for one run: timeline, playback, zoom/pan, compare (swipe / side by side), error, uncertainty and export layers, inspector. |
| **Research dashboard** | `/?view=research` | Eight sections: overview, performance metrics, head-to-head, calibration, error analysis, motion, monitoring, reports. |

It is **independent of the backend's own UI** (`web/frontend`, `web/static`) and talks to the FastAPI backend (`web/app.py`) over `/api`.
When no backend answers it runs on a **clearly labelled demo scene** (see [Demo and live modes](#demo-and-live-modes)).

> **Handing this over to integrate with a backend?** Read [`docs/INTEGRATION.md`](docs/INTEGRATION.md) next. The last full test and defect record is in [`docs/QA_REPORT.md`](docs/QA_REPORT.md). It lists every request, what is expected back, how each failure is handled, and which parts were verified against the real backend code.

## Prerequisites

- **Node.js ^20.19 or ≥ 22.12** (Vite 8 requirement). Developed on Node 24, npm 11.
- That is all you need to run, build and unit-test the app.
- **Optional, for the browser check scripts only:** Python 3.11+, `pip install playwright pillow`, and a Chrome/Chromium. Point the scripts at it with `CHROME_PATH` (default `/usr/bin/google-chrome`).
- **Optional, for the live-backend checks:** the SatTSR backend's Python dependencies (see the repository's `pyproject.toml`).

## Install and run

```bash
cd frontend-v2
npm install
npm run dev                       # http://localhost:5173
```

The dev server proxies `/api` to `http://localhost:8000`. To use another backend:

```bash
SATTSR_API_URL=http://127.0.0.1:8000 npm run dev        # PowerShell: $env:SATTSR_API_URL="http://127.0.0.1:8000"; npm run dev
```

> Use `127.0.0.1` rather than `localhost` on Windows if the backend only listens on IPv4.

Production build and preview:

```bash
npm run build                     # type-checks, then writes dist/
npm run preview                   # http://localhost:5190, also proxies /api (same SATTSR_API_URL variable)
```

## Configuring the backend URL

The app calls relative URLs (`/api/...`). There are four ways to make those reach your backend; the first three need no code or build change.

1. **Serve `dist/` from the backend** (recommended): the FastAPI app mounts a static folder at `/`. Copy `dist/` there, or pass `static_dir=Path("frontend-v2/dist")` to `create_app`. Same origin, no CORS.
2. **Reverse proxy**: serve `dist/` and forward `/api` to the backend.
3. **Dev/preview proxy**: `SATTSR_API_URL` as above.
4. **Another origin**: `VITE_API_BASE=https://host:port npm run build` (see `.env.example`). The backend currently sends no CORS headers, and the Console's PNG export needs same-origin images, so this option is **not fully supported today**. Details in `docs/INTEGRATION.md` §1.

All URL building goes through `src/api/base.ts`.

## Demo and live modes

On load, the app asks `GET /api/health` (1.5 s timeout). A healthy backend **with at least one run** gives **LIVE**; anything else gives **DEMO**.

| URL parameter | Effect |
|---|---|
| *(none)* | Auto: live if a backend answers, otherwise demo. |
| `?source=demo` | Always the demo. |
| `?source=live` | Try the backend; if it fails, fall back to the demo **and say why** in the banner. |
| `run=<id>`, `f=<frame>`, `mode=observe\|compare\|error\|sigma\|winds\|export` | Console state. The wordmark, Research and every "Open in Console" link keep `source` and `run`. |
| `view=research&s=overview\|metrics\|compare\|calibration\|errors\|motion\|monitor\|reports` | Research section. |
| `webgl=off` | Landing page: force the static poster instead of the 3D scene. |

**The demo is not SatTSR.** It is a procedurally generated scene (`src/domain/demoScene.ts`) with two naive stand-in predictors (a cross-fade and a hold-last). Every number the demo shows is computed from those generated fields, and every place it appears says so (banner, Research demo strip, inspector notes, report previews, exported PNG strips, downloaded JSON). Never change that. The demo's three runs: `demo-holdout`, `demo-observation-only`, `demo-season` (the last has 24 held-out frames, a stand-in report and a stand-in σ for exercising the uncertainty views). FSIM is intentionally missing in the demo.

The two sources implement the same interface (`RunSource` in `src/api/source.ts`), so no UI code knows which is active.

## Project structure

```
src/
  api/       RunSource interface, live client (live.ts), demo provider (demo.ts), response types (types.ts),
             source selection (boot.ts), backend base URL (base.ts)
  domain/    Pure logic, no React: colour maps, fields and error statistics, time, view maths, cloud-class window,
             availability rules, metrics (definitions, direction-aware margins, calibration, histograms), motion, report mirror,
             the generated demo scene. Unit-tested.
  console/   Console: Viewport (canvas pan/zoom/swipe/region), Timeline, ModeRail, Inspector, useLayers
  research/  Research shell, data hook (useResearch), SVG chart primitives (charts.tsx), shared UI (ui.tsx), sections/*
  landing/   Landing page: earth.ts (the three.js scene), HeroScene (lazy load + fallback), page sections,
             evidenceData.ts (figures quoted from the project's docs), procedural clouds, demo imagery
  shell/     URL state (router.ts, no router library) and the product switch (ProductNav)
  ui/        Icons and the provenance glyphs
  styles/    app.css (design tokens + Console), research.css (Research + shared chrome), landing.css (landing only)
public/earth/  NASA Blue Marble textures, hero posters, CREDITS.txt
scripts/     Browser checks, screenshot tools, the live-backend fixture builder (Python + Playwright)
docs/        INTEGRATION.md (the backend contract), QA_REPORT.md (defects found, results, performance)
```

Design system: tokens are CSS variables at the top of `src/styles/app.css`. Interface text is Instrument Sans, headings and big numbers Newsreader, coordinates / times / technical values IBM Plex Mono. **Provenance is a system, not decoration:** observed = cyan, solid, filled dot; synthetic = amber, dashed, hollow diamond; held-out truth = green, double line, triangle. Amber means nothing else. Research adds green ▲ "model better", violet ▼ "baseline better", grey-blue = "about equal", always with the arrow and words.

Dependencies: React 19; `three` (only the landing page, loaded lazily); `@fontsource/*` fonts. No UI, state, router or chart library. Charts are hand-built SVG.

## Build, test and check commands

```bash
npm run typecheck                          # tsc --noEmit
npm test                                   # 68 unit tests (vitest)
npm run build                              # production build into dist/

# Browser checks (need `npm run build`, then `npm run preview`, and the optional Python tools above):
python scripts/browser_checks.py demo      # Console: 38 checks, no backend needed
python scripts/research_checks.py          # Research: 73 checks
python scripts/landing_checks.py           # Landing: 94 checks (3D paints and animates, fallback, reduced motion, navigation, CSS does not leak, honesty, responsive)
python scripts/qa_sweep.py desktop|phone   # operates every control on every view; flags dead or error-producing ones (slow: ~15 min each)
python scripts/perf_probe.py               # requests, bytes and time-to-ready per view; production build

# Live-backend checks: see "Verifying against a backend" below.
python scripts/browser_checks.py live      # 27 checks against a real backend serving the fixture
python scripts/browser_checks.py down      # 5 checks with the backend unreachable (preview proxied to a closed port)

# Screenshots (written into screenshots/):
python scripts/shots.py                    # Console at 1440x900, 820x1180, 390x844
python scripts/research_shots.py           # Research at 1440x900, 1280x800, 820x1180, 390x844
python scripts/landing_shots.py            # Landing, all sizes (POSTER=1 rewrites public/earth/hero-poster-*.jpg)
```

Set `BASE_URL` to test another host or port. On Windows use `python` (not `python3`) and `PYTHONIOENCODING=utf-8`.

Some unit tests read the repository's own files when `docs/` and `src/sattsr/` sit next to `frontend-v2/`: every figure on the landing page's evidence section must appear verbatim in its source `docs/*.md`, and the colour table must equal `src/sattsr/viz/colormap.py`. They skip themselves when those files are absent.

### Verifying against a backend

```bash
# from frontend-v2/, in an environment with the backend's dependencies:
PYTHONPATH="../src;.." python scripts/make_live_fixture.py /tmp/live_runs     # real writers, INVENTED pixel values (use ":" instead of ";" on Linux/macOS)
python -c "import uvicorn; from web.app import create_app; uvicorn.run(create_app('/tmp/live_runs'), host='127.0.0.1', port=8000)"
SATTSR_API_URL=http://127.0.0.1:8000 npm run preview -- --port 5191
BASE_URL=http://127.0.0.1:5191/ python scripts/browser_checks.py live
```

The fixture is plumbing only: it proves the frontend reads the real response shapes. It says nothing about model quality, and the UI would present it as live data from a backend that happens to be a test one.

## Scientific safeguards to keep

- Cloud class and its basis come from `/metadata`; the app never recomputes it from synthetic pixels.
- Modes that cannot run say why (`src/domain/availability.ts`); nothing is faked. No variance field → no uncertainty or reliability diagram. No holdout → no metrics.
- Metric direction is applied per metric (lower wins for MAE/RMSE/MSE, higher for PSNR/SSIM/FSIM) and unit-tested. No overall winner is ever declared. MAE leads because it reads in kelvin; the UI states that the backend's own head-to-head default verdict metric is PSNR.
- Motion is image motion, not wind, unless scored against an operational wind product.
- The landing page's evidence figures are quoted from the project's own result files and name them. Weaker results (the early calibration number, the rejected 10-minute test) are shown as such.
- Exports carry provenance in the file (burned-in strip on PNGs; "DEMO" in the name and body of the evidence JSON).

## Known limitations

- **No real SatTSR run has been seen by this frontend.** Live behaviour was verified against a fixture built by the backend's own writers, served by the real FastAPI app (27 + 5 checks). Real grid sizes, latency, an AMV payload with a NOAA reference, and a full export queue → download cycle remain to be confirmed (`docs/INTEGRATION.md` §7).
- The Console's **Motion** mode is intentionally "Not built yet"; motion analysis lives in Research.
- Fields are fetched per frame (about 3.9 MB raw on a full GOES grid, up to three per frame in Compare/Error). Long scrubs on large grids load lazily.
- **Cross-origin backends** are not fully supported (backend sends no CORS headers; PNG export needs same-origin images).
- **3D landing page:** verified on Chrome's software renderer. Real GPU and real-phone frame rates were not measured; Safari and Firefox were not tested. The surface is NASA Blue Marble at 2048 px; the cloud layer is procedural and decorative (the page says so).
- Chart colours are the provenance tokens and keep the Console's identity. A palette validator rates them lighter than its dark-mode lightness band (colour-blind separation and contrast pass); every series also carries a shape and a label.
- Browser coverage: Chrome only.

## Troubleshooting

| Symptom | Cause |
|---|---|
| Banner says `DEMO` although the backend is running | Backend not reachable from the dev server: check `SATTSR_API_URL`, use `127.0.0.1`, open `/api/health` through the same origin. `?source=live` shows the reason. |
| `vite preview` says another preview process is running | `npx vite preview --bypass-lock` |
| Browser scripts cannot find Chrome | Set `CHROME_PATH`. |
| `ModuleNotFoundError: sattsr` in the fixture script | `PYTHONPATH` entries are separated by `;` on Windows, `:` elsewhere. |
| Landing page shows a still image | WebGL is unavailable or disabled, or `?webgl=off`: the fallback poster is deliberate. |
