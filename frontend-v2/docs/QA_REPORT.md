# Final QA report

Scope: a stabilisation pass over the finished frontend (landing page, Console, Research dashboard). No redesign and no new features;
only defects, verification and handoff material. Everything below was executed on the final build unless marked otherwise.

## 1. Defects found and fixed

| # | Defect | Severity | How found | Fix |
|---|---|---|---|---|
| 1 | **Landing-page CSS leaked into the other views.** `landing.css` loads lazily but stays in the page after a single-page navigation. Its unscoped `.rail`, `.axis`, `.hero*`, `.wrap` collided with the Console and Research. After *landing → Open Console* the Console's mode rail collapsed to 2 × 150 px and the timeline axis became 76 px tall; the Research overview hero grew to a full 900 px; a Research export form lost its layout. | **High** (the Console looked broken after the natural first click) | Class-name collision scan between the three stylesheets, then reproduced in the browser | Landing-only names (`.m-rail`, `.g-axis`, `.l-hero`, `.l-actions`, …) and `.landing .wrap`. Regression check added (`landing_checks.py`: Console layout identical before/after a landing visit; Research hero and section width unchanged). |
| 2 | **The approved landing hero depended on that same leak.** Its narrow left-column layout came from Research's `.hero` grid rule. Renaming the classes widened the copy across the satellite. | High (caught by pixel-diffing against the approved screenshots) | Pixel diff of every landing screenshot | The two-column hero is now explicit in `landing.css`. Check added (hero copy stays in the left column at ≥ 1100 px). Evidence: `screenshots/qa/landing-hero_BEFORE-fix.png` / `_AFTER-fix.png`. |
| 3 | **Research requested `/report` and `/head-to-head` for runs with `has_report: false`**, producing guaranteed 404s and console noise on a live backend. | Medium | First live run against the real FastAPI app | Gated on the run list's `has_report` flag, as `/validation` already was on `holdout`. |
| 4 | **Cloud-texture generation could stall the main thread** (fixed rows per frame: 31 long tasks, up to 1.6 s on the desktop software renderer). | Medium (worse on slow phones) | Long-task measurement | Time-budgeted painter (10 ms per frame): 7 long tasks. A `data-clouds="ready"` flag lets tests wait for completion. |
| 5 | **WebGL probe created a throw-away context, then three.js created a second one**; the probe also accepted WebGL1, which this three.js cannot use. | Low | Review during the performance work | One WebGL2 context, created on the real canvas and handed to three.js. WebGL1-only browsers now fall back cleanly. |
| 6 | **No way to point the build at a different backend**; `/api` was hard-coded in ~20 places. | Medium (handoff blocker) | Integration review | `src/api/base.ts` (`apiUrl`, `VITE_API_BASE`), unit-tested, verified to redirect requests. Same-origin remains the default and the supported route (see `docs/INTEGRATION.md` §1). |
| 7 | **The Console had never been captured at 1280 × 800**, one of the four required sizes. | Process | Coverage review | Added to `shots.py`; all ten Console views reviewed, no defects. |
| 8 | Test-suite fragility (fixed waits against a slower real backend, a stale Phase-3 assertion about the landing placeholder, a check measuring a legend circle as data). | Test-only | Failing checks, each investigated before being changed | Checks now wait for the actual condition; the stale assertion now tests the real landing page. No product behaviour was changed to make a check pass. |

Not defects, deliberately left alone: the Console's **Motion** mode is "Not built yet" (labelled, disabled with a reason; Research has motion
analysis); controls that are already selected change nothing when clicked.

## 2. Verification results (final build)

| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | clean |
| Unit tests | **68 / 68** (includes: figures on the landing page appear verbatim in the project's result files; colour table equals the backend's; metric direction; base-URL joining) |
| Production build | succeeds; no warnings |
| Console browser checks | **38 / 38** |
| Research browser checks | **73 / 73** |
| Landing browser checks | **94 / 94** |
| **Live checks against the real FastAPI backend** (fixture built with the backend's own writers, report from `write_report`) | **27 / 27** (12 Console, 15 Research) |
| Backend unreachable (`?source=live`, auto, Research) | **5 / 5**, falls back to the labelled demo and says why |
| Backend's own web tests (`tests/web/test_app.py`), run unchanged in an isolated environment | 48 passed |
| Control sweep, desktop (every visible control operated on a fresh page, on the final build) | 371 controls: 343 changed something; the other 28 are already-selected options. 0 console errors, 0 failed requests, 0 dead links, every disabled control states a reason |
| Control sweep, phone (final build) | 340 controls: 320 changed something; 15 already-selected options; 5 stage-toolbar buttons physically covered by the open details sheet (by design; its close button is the way back). 0 errors |
| `npm audit` | 0 vulnerabilities |
| Dependencies | every entry in `package.json` is imported; the only addition since Phase 3 is `three` (+ `@types/three`), lazy |
| Screenshot diffs vs the approved sets | Console 38 images: 0.00 % pixels differ. Landing, non-3D sections: 0.00 %. Research: ≤ 0.42 % (the section-tab row's scroll position at capture time) |

## 3. Performance (production build, headless Chrome, no throttling)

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

## 3b. Items verified only partially

- A real SatTSR run: none was available. Live behaviour is verified against a fixture with invented pixels.
- A full export queue → download cycle, and an AMV payload with a real NOAA reference, were not exercised.
- Browsers: Chrome only.

## 4. Reproducing

See the README ("Build, test and check commands", "Verifying against a backend") and `docs/INTEGRATION.md` §8. Control sweep: `python scripts/qa_sweep.py desktop|phone`. Performance: `python scripts/perf_probe.py`.
