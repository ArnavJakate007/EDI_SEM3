# QA report

Last updated 2026-12-11, after the final QA pass. Section 2 was run on the current code. Section 3 lists older results that have
**not** been re-run since, and applies only to the original build (commit `e9decb4`).

**The real model and backend integration is unverified.** Nothing here is validation against the team's SatTSR backend, a real
run or real satellite data. No such run has been available.

## 0. Corrections to earlier versions of this report

| Earlier statement | What was actually true |
|---|---|
| "All ten Console views reviewed [at 1280 × 800], no defects." | Wrong. In those very captures the speed control covers "Next frame" and "Next observation". The covering happened from 1100 to 1439 px wide, including **Play** at 1100 to 1199 px, and was present in the original build. Fixed now (row 17 below). |
| Screenshots named `compare-side.png` showed side by side. | The 1440 × 900 and 1280 × 800 files showed the **swipe** layout: the script used a URL parameter the app does not have. They are kept, renamed, in `screenshots/historical/`; genuine captures replace them, and the script now asserts the layout before saving. |
| "Live checks against the real FastAPI backend." | The server was the repository's own FastAPI app, but serving a **fixture with invented pixels**. It checks request and response shapes. It is not validation against the team's backend or any real run. |

## 1. Defects found and fixed

| # | Defect | Severity | How found | Fix |
|---|---|---|---|---|
| 1 | **Landing-page CSS leaked into the other views.** `landing.css` loads lazily but stays in the page after a single-page navigation. Its unscoped `.rail`, `.axis`, `.hero*`, `.wrap` collided with the Console and Research. After *landing → Open Console* the Console's mode rail collapsed to 2 × 150 px and the timeline axis became 76 px tall; the Research overview hero grew to a full 900 px; a Research export form lost its layout. | **High** (the Console looked broken after the natural first click) | Class-name collision scan between the three stylesheets, then reproduced in the browser | Landing-only names (`.m-rail`, `.g-axis`, `.l-hero`, `.l-actions`, …) and `.landing .wrap`. Regression check added (`landing_checks.py`: Console layout identical before/after a landing visit; Research hero and section width unchanged). |
| 2 | **The approved landing hero depended on that same leak.** Its narrow left-column layout came from Research's `.hero` grid rule. Renaming the classes widened the copy across the satellite. | High (caught by pixel-diffing against the approved screenshots) | Pixel diff of every landing screenshot | The two-column hero is now explicit in `landing.css`. Check added (hero copy stays in the left column at ≥ 1100 px). Evidence: `screenshots/qa/landing-hero_BEFORE-fix.png` / `_AFTER-fix.png`. |
| 3 | **Research requested `/report` and `/head-to-head` for runs with `has_report: false`**, producing guaranteed 404s and console noise on a live backend. | Medium | First live run against the real FastAPI app | Gated on the run list's `has_report` flag, as `/validation` already was on `holdout`. |
| 4 | **Cloud-texture generation could stall the main thread** (fixed rows per frame: 31 long tasks, up to 1.6 s on the desktop software renderer). | Medium (worse on slow phones) | Long-task measurement | Time-budgeted painter (10 ms per frame): 7 long tasks. A `data-clouds="ready"` flag lets tests wait for completion. |
| 5 | **WebGL probe created a throw-away context, then three.js created a second one**; the probe also accepted WebGL1, which this three.js cannot use. | Low | Review during the performance work | One WebGL2 context, created on the real canvas and handed to three.js. WebGL1-only browsers now fall back cleanly. |
| 6 | **No way to point the build at a different backend**; `/api` was hard-coded in ~20 places. | Medium (handoff blocker) | Integration review | `src/api/base.ts` (`apiUrl`, `VITE_API_BASE`), unit-tested, verified to redirect requests. Same-origin remains the default and the supported route (see `docs/INTEGRATION.md` §1). |
| 7 | **The Console had never been captured at 1280 × 800**, one of the four required sizes. | Process | Coverage review | Added to `shots.py`. The review of those captures missed row 17: see section 0. |
| 8 | Test-suite fragility (fixed waits against a slower real backend, a stale Phase-3 assertion about the landing placeholder, a check measuring a legend circle as data). | Test-only | Failing checks, each investigated before being changed | Checks now wait for the actual condition; the stale assertion now tests the real landing page. No product behaviour was changed to make a check pass. |

### Found later (Phase 3A audit, fixed in 3B-0)

| # | Defect | Fix |
|---|---|---|
| 9 | A newly selected frame's time appeared over the previous frame's picture, values and metadata while loading. | Everything is keyed to its frame; a held picture is dimmed and named, its numbers withheld. |
| 10 | Playback froze on a backend slower than the frame rate. | Playback waits for the next frame, loads one ahead, with bounded concurrency. |
| 11 | The exported PNG's provenance strip was cut off at narrow widths, including "DEMO DATA". | The strip wraps. |
| 12 | Provenance labels were hidden under the stage toolbar. | Labels are placed clear of it, one per comparison pane. |
| 13 | A failed load had no way forward, and the badge could still say LIVE. | Recovery screen with Retry, other runs and the labelled demo; backend status in the header. |

### Found in the 3B-0 reliability review

| # | Defect | Fix |
|---|---|---|
| 14 | One missed health check, possibly caused by one slow request, marked the whole backend as not responding. | Two consecutive failures are needed; one success restores (`src/api/health.ts`). |
| 15 | A request timeout was not told apart from an outage, did not cover the response body, and could not be configured. | `VITE_REQUEST_TIMEOUT_MS`, default 60 s (not measured against a real backend), separate message and recovery text. |
| 16 | Research kept saying LIVE after the backend stopped. | Research uses the same health monitor as the Console. |
| 17 | Timeline buttons covered by the speed control at 1100 to 1439 px (see section 0). | In that range the legend stacks and the control group keeps its own width. Unchanged at 1440 px and above. |
| 18 | One failed layer (for example the baseline) blanked the whole comparison. | Each layer loads and retries on its own; a missing one says so in its pane and is never drawn from another picture. |

### Found during the 3B-1 visual foundation

| # | Defect | Fix |
|---|---|---|
| 19 | At 1440 px the timeline controls overlapped the "last frame" button by 4 px (present before 3B-1; row 17 had missed it). | The legend also stacks up to 1599 px. The check now fails on any intersection, not only on a covered sample point. |
| 20 | A 360 px phone's "layer unavailable" notice could be wider than its half pane (a latent layout fault, exposed by the larger text). | The notice's column takes the pane's width. |
| 21 | A test race in `console_checks.py`: "retry while still down" could pass on the old screen before the retry had run. | It now waits for the screen the retry produced. |

### Found while building the 3B-2 workspace (introduced and fixed inside that phase)

On a phone the details sheet's scrolled content painted over its Close button; at 360 px a comparison label slid out of its half; the first
version of the unavailable-mode notice took up to 56 % of a phone picture's area. All three are covered by `console_checks.py` or
`workspace_checks.py` now. One existing check was adapted: the stage-label check accepts stacked side-by-side panes (first label above the
pictures, second in the gap between them).

### Found while building the 3B-3 inspector, metrics and export

| Defect | Fix |
|---|---|
| Only the plain frame could be saved as PNG: Compare, Error and Uncertainty could not be exported at all, and the strip named neither the view nor the model. | Each of those panels saves its own view; the strip names view, run, frame, time and predictors, and carries the colour scale. |
| Collapsing the inspector reset zoom and pan. | They are kept. The one check that asserted the refit now asserts the zoom is kept. |
| The short unavailable-mode notice dropped the full reason from the button (five existing checks failed). | The full reason is back in it for assistive technology; the short one is shown. |
| On phones the new two-line caption overflowed 1 px into the toolbar (two existing checks failed). | Row gap removed. |

### Found during the Phase 4 Research redesign

| Defect | Fix |
|---|---|
| The new section header pushed the Performance chart below the fold at 1440×900 (the tooltip check failed). Introduced in this phase. | Header, spacing and the metric panels were tightened; the check is unchanged. |
| The demo banner was cut off at 820 px. Introduced in this phase. | It wraps. |
| On phones the report table hid its header, so the model and baseline values had no names. Present before this phase. | Each value is labelled. |

### Found in the final QA pass

| Defect | Fix |
|---|---|
| The Console offered an all-frames animation, and Research a batch PNG zip, in which synthetic frames carry no label inside the file. The file name was the only marker (none at all inside the zip). | Both are switched off with the reason shown; a finished PNG job has no download link. NetCDF (per-frame flag), the Console's own PNG export and the observed-only animation stay. See `docs/INTEGRATION.md` §3.16. |
| Landing, "observation gap": the two captions under the time axis printed over each other while scrolling between them, and stayed so if the reader stopped there. Present since the original build. | One fades out before the other fades in. Resting states are unchanged. |
| When the Console inspector was scrolled, its collapse button sat directly on the text and buttons passing under it. | It has the panel's background. No visible change at rest. |
| The header badge said LIVE beside a request that had failed, which read as "everything is working". | It now says `LIVE · SatTSR backend reachable`, which is all it measures, and Research's run error says when it was one failed request rather than an outage (two checks added). |
| `docs/INTEGRATION.md` listed the animation routes as unused, although the Console requests the observed-only WebP. | Corrected. |

One check was replaced, because the behaviour it asserted is no longer wanted: `inspector_checks.py` used to download the
all-frames animation and check its file name. It now checks that the option is off with its reason, that the file is never
requested, that the observed-only animation still downloads, and that batch PNG cannot be chosen or downloaded.

The unexplained mock-backend crash from 3B-2 did not recur in five further runs of `reliability_checks.py` (three on the 3B-2 build with
full output kept, two on the current one). Its cause is still unknown.

Not defects, deliberately left alone: the Console's **Motion** mode is "Not built yet" (labelled, disabled with a reason; Research has motion
analysis); controls that are already selected change nothing when clicked.

## 2. Verification on the current code (2026-12-11)

Chrome only, headless, on one Windows laptop.

| Check | Result | What it runs against |
|---|---|---|
| TypeScript (`tsc --noEmit`) | clean | |
| Unit tests | **127 / 127** | |
| Production build | succeeds | |
| Console resilience (`console_checks.py`) | **64 / 64** | mock backend inside the browser |
| Timeouts, health, partial comparison, Research status, timeline (`reliability_checks.py`) | **47 / 47** | mock backend; timeouts use a 2 s build |
| Workspace layout, inspector collapse, timeline, touch sizes (`workspace_checks.py`) | **31 / 31** | labelled demo |
| Inspector order, metrics, export contents, blocked exports (`inspector_checks.py`) | **26 / 26** | labelled demo and mock backend |
| Console (`browser_checks.py demo`) | **38 / 38** | labelled demo |
| Research (`research_checks.py`) | **73 / 73** | labelled demo |
| Landing (`landing_checks.py`) | **110 / 110** | static build |
| Contract (`browser_checks.py live`) | **27 / 27** | the repository's FastAPI app serving an **invented** fixture |
| Backend unreachable (`browser_checks.py down`) | **5 / 5** | preview proxied to a closed port |

| The backend's own web tests (`tests/web/test_app.py`), isolated environment | **48 passed** | the repository's backend code |

Also checked in this pass:

- Every view captured at 1440 × 900 and 390 × 844 (`screenshots/final/`) and scrolled screen by screen: no page-level
  horizontal overflow and no page or console errors. The images were reviewed by eye.
- Compared with the approved 3B-3 build, pixel by pixel: the Console's four views (first screen, 1440, 820 and 390 px) and the
  whole Landing page, screen by screen (`?webgl=off`, same three widths): no differing pixels once both had finished loading.
- Single-frame and run NetCDF files made by the backend's own code from the invented fixture keep the `synthetic` flag.
- Research series colours pass the palette checks (lightness, chroma, colour-vision separation, contrast) on the figure surface.

## 3. Older results, not re-run (original build, `e9decb4`)

| Check | Result then |
|---|---|
| Control sweep, desktop | 371 controls: 343 changed something, 28 already selected; 0 console errors, 0 failed requests. It did not detect row 17: its viewport was wide enough. |
| Control sweep, phone | 340 controls: 320 changed something, 15 already selected, 5 stage-toolbar buttons covered by the open details sheet (by design) |
| `npm audit` | 0 vulnerabilities (no dependency has been added since) |

### Performance (production build, headless Chrome, no throttling)

| View | Requests | Transferred (uncompressed) | JS | Ready | Console errors / failed requests |
|---|---|---|---|---|---|
| Console (demo) | 10 | 573 kB | 384 kB | 1.4 s | 0 / 0 |
| Research overview (demo) | 10 | 573 kB | 384 kB | 1.7 s | 0 / 0 |
| Landing, WebGL | 15 | 1.5 MB | 964 kB (three.js 559 kB, lazy) | 4.0 s | 0 / 0 |
| Landing, fallback | 13 | 719 kB | 419 kB | 0.8 s | 0 / 0 |

- gzip sizes: main bundle 120 kB, landing 11 kB, three.js chunk 140 kB. Three.js is requested only on the landing page when WebGL 2 works, and never by the Console (checked).
- Textures: 246 kB (2048 px) or 64 kB (1024 px, phones); posters 60 to 95 kB.
- Fonts: 7 requests, 127 kB per view.
- **Not measurable here:** frame rate and start-up cost on a real GPU or phone. On the software renderer the hero runs at about 11 fps and has three start-up tasks of 0.8 to 1.6 s that coincide with WebGL context creation and first render; the same page without WebGL has a longest task of 234 ms. They are expected to be far smaller on hardware, but that is unverified.
- Possible later optimisation (not done, not needed): Research could be code-split from the Console bundle (about 100 kB).

## 3b. Not verified

- A real SatTSR run, real data, or the team's backend. Grid sizes, latency, and whether the 60 s limit and 10 s health interval suit it are unknown.
- A full export queue → download cycle, and an AMV payload with a real NOAA reference.
- Browsers other than Chrome; physical phones and tablets; a screen-reader pass.
- Printing or saving the report as PDF, by eye, since the Research restyle.
- The control sweep and performance figures in section 3 predate the redesign.

## 4. Reproducing

See the README ("Build, test and check commands", "Verifying against a backend") and `docs/INTEGRATION.md` §8. Mock-backend suites: `python scripts/console_checks.py` and `python scripts/reliability_checks.py`. Control sweep: `python scripts/qa_sweep.py desktop|phone`. Performance: `python scripts/perf_probe.py`.
