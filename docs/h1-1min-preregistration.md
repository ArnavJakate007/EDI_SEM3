# Pre-registration: H1-1min and H2-1min on 1-minute GOES-19

Written 2026-12-16, before any model is trained on 1-minute data and before any test
day is scored. The models specified here do not yet exist. Any result obtained before
this document is committed does not count as a confirmatory test.

## Why this test exists

The original H1 (model beats Farneback on 1-minute GOES-19) was tested using models
trained at `cadence_minutes: 10` — a 10-minute frame-pair task. The test, however,
scored those checkpoints on 1-minute frame pairs. That is a distribution shift: the
model's flow estimator was trained on displacements 10× larger than those it was tested
on, and Farneback is already near-optimal at 1-minute displacements. The wide bootstrap
intervals and seed-to-seed variance in the original H1 result (`docs/test-result-tables.md`)
are consistent with this explanation.

This test trains fresh arms directly on 1-minute data and re-applies H1's acceptance
rule unchanged.

## Models: to be trained, then frozen before scoring

Three fresh checkpoints trained from `configs/paper_classical_1min.yaml`:

- `checkpoints/paper_classical_1min_s1337/best.pt`
- `checkpoints/paper_classical_1min_s2024/best.pt`
- `checkpoints/paper_classical_1min_s7/best.pt`

Each is selected by best validation PSNR on its own seed's validation weeks. No
checkpoint may be retrained or reselected after any test-set frame is scored.
SHA-256 of each `best.pt` is recorded in the evaluation report.

## Data

- Cache: `cache/goes19_1min` (57 days, April 2025 – October 2026)
- Cadence: 1 minute; tolerance: 0.5 minutes
- Split: week-blocked, quota order (70 / 15 / 15 train / val / test)
- Manifest frozen to: `experiments/manifests/split_1min_v1.csv` (committed before training)
- The test rows of that manifest are the only observations that may be scored here.

## Triplets

Standard `build_triplets` with `step=1 min`, `tolerance=0.5 min`. Target frame is the
one closest to the midpoint of the outer two. Every test-split triplet is scored; no
subsampling.

## Baselines

- `farneback`: OpenCV Farneback optical flow (same parameters as all prior evaluations)
- `linear`: bilinear temporal blend (the trivial lower bound)

## Rules — H1's own, unchanged

**H1-1min:** The classical-flow model beats Farneback on MAE **and** RMSE, block-bootstrap
interval clear of zero, in **at least 2 of 3 seeds**.

**H2-1min:** The classical-flow model beats the linear baseline on PSNR: all three
per-seed deltas positive, mean above +0.3 dB.

Intervals: percentile block bootstrap over ISO weeks (one block per week in the test
set). With fewer than 8 test weeks the bootstrap is indicative only, not a calibrated
95% interval; this will be noted in the result doc.

## Analysis

`scripts/paired_seeds.py` over `reports/h1_1min/`, reading files matching
`test_classical_1min_s*.json`. The script is unchanged from the H1 and H1' analyses.

## What this test does not decide

- It is not a replication of H1' (mesoscale 10-minute task) — different task, different data.
- It does not replace or supersede the original H1 verdict (rejected). Both results stand.
- A pass here establishes that a model trained on 1-minute data beats Farneback on the
  1-minute task — a narrower, more direct claim than H1 made.

## Correction note, 2026-12-23

Added after the results were in. The registered text above is left unchanged.

"Why this test exists" misdescribes the original H1. H1 was **not** scored on 1-minute
frame pairs: it was scored on the 10-minute test split, with 10-minute-trained models
(`docs/test-split-preregistration.md`, `docs/test-result.md`). The failure was not
attributed to distribution shift. The documented cause, from a post-hoc diagnostic, is a
protocol deviation in the missing-data fill: missing pixels reached the model as 180 K
but reached Farneback as the field mean.

This does not change the H1-1min or H2-1min models, data, acceptance rules or analysis.
The original H1 verdict (rejected) stands.
