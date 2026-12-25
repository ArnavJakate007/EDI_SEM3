# README redesign: change report

Date: 2026-12-24. Scope: documentation and visuals only. Nothing under `src/`, `configs/`, `experiments/`, `web/`, `reports/` or `tests/` changed, and no model was trained.

## Files

**Modified:** `README.md`.

**Created:**

- `docs/assets/`: hero, diagrams, badge strip, comparison figures, result charts, dashboard screenshots and provenance files
- `docs/results/`: result summaries and per-sample tables exported from the recorded reports
- `docs/reproducibility.md`, `docs/glossary.md`, `docs/commands.md`, this report
- `scripts/`: `export_result_summaries.py`, `figure_style.py`, `make_comparison_figures.py`, `make_diagrams.py`, `make_hero.py`, `make_result_charts.py`, `capture_dashboard.mjs`

Detail that left the README (per-seed tables, checkpoint hashes, integrity notes, glossary, command list) is in the documents above. The older figures in `docs/figures/` are kept but no longer shown in the README.

## Figures and their sources

Paths are relative to `docs/assets/`.

| Figure | Source | Redrawn from a clone? |
|---|---|---|
| `hero-sattsr.png` | GOES-19 frames of the H1′ median case, `clean_classical_s1337`, one NOAA full-disk file (name and SHA-256 in `hero-sattsr.json`) | No: needs weights |
| `problem-observation-gap.svg` | Conceptual, labelled as not satellite data | Yes |
| `system-architecture.svg`, `model-architecture.svg` | The source code | Yes |
| `reconstruction-comparison.png`, `-1min.png` | GOES-19 frame cache and checkpoints; cases chosen from `docs/results/samples/` | No |
| `results/model-comparison.png`, `seed-consistency.png`, `performance-improvement.png` | `docs/results/` | Yes |
| `results/uncertainty-calibration.png` | `docs/results/calibration/` | Yes |
| `results/uncertainty-cases.png` | GOES-19 frame cache, `var_s1337` | No |
| `dashboard/*.png` | Screenshots of the local app showing a GOES-19 run for 2026-01-15, made with `var_s1337` | No |

The comparison cases are the nearest-rank median and 90th percentile of SatTSR's per-sample error. The generator stops if a redrawn case differs from the recorded error by more than 0.001 K.

## Not produced

- **INSAT imagery:** redistribution permission is unresolved. INSAT results are reported as text only, and existing INSAT files are untouched.
- **Himawari figures:** no per-sample summaries were exported for Himawari; its results are text from `docs/himawari-sweep-result.md`.
- **Motion-tab screenshot:** not captured, as the run has no motion-vector product.

## How numbers were checked

- GOES-19 values come from `docs/results/`. The exporter stops unless per-sample means equal the report summaries and the recorded H1, H1′ and H1-1min MAE-margin intervals are reproduced.
- INSAT, Himawari and G2 to G4 values are copied from their result documents in `docs/`.
- Parameter counts were counted on the built model.

## Checks run

| Check | Result |
|---|---|
| Local links, images and anchors in the five new or changed documents | 53 checked, none broken |
| SVG files parse; new text files scanned for local paths and credentials | No problems |
| Layout at 912 px and 390 px | No broken images, no sideways page overflow |
| `ruff check`, `ruff format --check` | Pass |
| Front end: typecheck, tests, build to a temporary folder | Pass, 168 tests |
| Fresh clone: install, synthetic demo, result charts, `sattsr --help` | Pass; redrawn charts identical |
| Fresh clone: fast Python tests | 953 passed, none failed |
| GitHub's rendering of the pushed branch, 1280 px and 390 px | No broken images, no sideways page overflow |
| CI on the pull request | Lint, pyright, front-end build and tests on Python 3.11, 3.12 and 3.13 pass |

The first fresh-clone test run failed: four of the new scripts had no `--help`, which `tests/test_scripts.py` requires. The scripts were fixed; the test was not changed.

**Not checked:** the quickstart by hand on Linux or macOS (the manual run was on Windows), and `scripts/download_goes19.py`.

## Remaining limitations

- Dense charts are small on a phone and need to be opened to read.
- Redrawing the model-output figures on a GPU changes a few pixels by at most 3 of 255.
- `docs/results/` adds about 13 MB and `docs/assets/` about 9 MB.
- The exporter and the model-output generators need reports, caches or weights that are not published.
- `docs/claims-audit.md` was not re-run against the new README wording.
- Still open, outside this change: the `/dashboard` address returns 404, no license is chosen, and weights are not released.
