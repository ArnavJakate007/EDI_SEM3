# INSAT stratified-test result (v3): the margin holds outside convective too

**2026-12-06.** `scripts/insat_category_census.py` found the 50-day INSAT archive has
no day where clear or cyclonic dominates at all, and only 3 of 50 where stratiform
does -- a category-balanced split was never achievable. Of those 3 stratiform days,
none had landed in v2's test split by chance of the ordinary quota draw (2 went to
train, 1 to val), so v2's test numbers (373/378 convective, 5 stratiform, 0 clear, 0
cyclonic) describe convective-regime performance almost exclusively. This pins one
stratiform day into each split instead, so test gets deliberate non-convective
coverage. Full setup: `docs/insat-raft-ablation-result.md`'s sibling pre-work and
`scripts/freeze_insat_split_v3.py`.

## Setup

- **Split**: `experiments/manifests/insat_days_v3.json` -- v2's quota draw (val 0.2,
  test 0.2, seed 1337) over the same 50 days, with `2026-01-11` pinned to test,
  `2026-03-18` to val, `2024-01-23` to train (the 3 stratiform-dominant days, assigned
  by the same seeded systematic draw the rest of this project uses, not hand-picked).
  Confirmed by direct comparison that the live config (`configs/insat_v3.yaml`)
  rebuilds this manifest exactly: 1,188 / 373 / 386 triplets.
- **Checkpoint**: `checkpoints/insat_v3_s1337/best.pt`, same recipe as v2 (classical
  flow, no frozen layers, 10 epochs, lr 5e-5, head LR multiplier 10x, starting from
  `checkpoints/clean_classical_s1337/best.pt`). Val PSNR moved 30.34 -> 30.48 dB.
- **Evaluation**: `reports/insat_v3_test.json`, all 386 test triplets scored.

## Result

Test composition changed as intended -- a real mix now, not near-pure convective:

| category | v2 test | v3 test |
|---|---:|---:|
| convective | 373 | 328 |
| stratiform | 5 | 49 |
| clear | 0 | 9 |
| cyclonic | 0 | 0 |

**Overall v3 numbers are not comparable to v2's overall numbers** -- they now average
over an easier mix (clear/stratiform frames score ~3 dB higher than convective ones,
see below), so a higher v3 PSNR would be a composition effect, not model improvement.
The only fair comparison is per category, against v2's convective-only result:

| category | method | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---:|---:|---:|---:|
| convective (v3, n=328) | model | 2.947 | 5.087 | 29.626 | 0.8320 |
| convective (v3, n=328) | farneback | 3.081 | 5.306 | 29.256 | 0.8172 |
| convective (v2, n=373, for reference) | model | 2.945 | 5.015 | 29.688 | 0.8363 |
| convective (v2, n=373, for reference) | farneback | 3.081 | 5.248 | 29.295 | 0.8219 |
| stratiform (v3, n=49) | model | 1.640 | 3.307 | 33.234 | 0.9076 |
| stratiform (v3, n=49) | farneback | 1.704 | 3.447 | 32.872 | 0.8997 |
| clear (v3, n=9) | model | 1.724 | 3.387 | 32.958 | 0.8983 |
| clear (v3, n=9) | farneback | 1.787 | 3.533 | 32.592 | 0.8901 |

**The margin over Farneback holds, and is remarkably consistent, across every category
now represented:** +0.370 dB PSNR (convective), +0.362 dB (stratiform), +0.366 dB
(clear). Convective performance itself barely moved between v2 and v3 (29.69 vs 29.63
dB model, 29.30 vs 29.26 dB Farneback) despite drawing from a different 328-vs-373
subset of convective triplets -- the result is not sensitive to exactly which
convective days happen to be in test.

**This answers the open question plainly: the fine-tune's advantage over Farneback is
not a convective-regime artifact.** It was only ever measured on convective data before
now; it holds just as well, by essentially the same margin, on stratiform and clear
scenes.

## Honesty notes

- **Cyclonic remains entirely unrepresented** -- the archive itself has no day where it
  dominates, so this fix could not and does not address that gap. Only new data from a
  cyclone period would.
- **9 clear-category test triplets is a thin sample** -- the clear-category numbers
  above describe a much smaller n than stratiform or convective and should be read with
  that in mind.
- **Single seed, no confidence interval**, same caveat as the RAFT ablation -- this
  checks that the margin generalizes across categories, not that it is statistically
  bulletproof at each one. The multi-seed replication (`docs/insat-multiseed-result.md`)
  remains the source for the project's confidence-interval evidence, on the v2 split.
- The stratiform-day pins were decided by the same seeded draw used everywhere else in
  this project, not chosen after seeing any result -- the split was frozen
  (`insat_days_v3.json`) before this fine-tune or evaluation ran.
