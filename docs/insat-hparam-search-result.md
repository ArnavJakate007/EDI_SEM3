# INSAT hyperparameter search result: the inherited defaults were already near-optimal

**2026-12-07.** Pre-registered in `docs/insat-hparam-search-preregistration.md` before
any of the 9 grid points below was fine-tuned. Search script:
`scripts/insat_hparam_search.py`. Full log: `experiments/insat_hparam_search.json`.

## Setup

3x3 grid, full factorial, on `configs/insat_v3.yaml`'s pinned-stratiform split, seed
1337, classical flow, 10 epochs, every run starting from
`checkpoints/clean_classical_s1337/best.pt`:

- `lr` in {2.5e-5, 5e-5, 1e-4}
- `lr_head_multiplier` in {5, 10, 20}

Ranked by best-epoch validation PSNR only (read straight from each `best.pt`, no
evaluation run spent per combination). The test split was reserved for exactly one
confirmation run on the winner, fixed by the rule before any combination was scored.

## Grid result

| lr | lr_head_multiplier | best val PSNR (dB) | best epoch |
|---:|---:|---:|---:|
| 5e-5 | 20 | 30.503 | 8 |
| 1e-4 | 20 | 30.500 | 10 |
| 5e-5 | 10 | 30.499 | 10 |
| 2.5e-5 | 20 | 30.495 | 10 |
| 1e-4 | 10 | 30.495 | 8 |
| 1e-4 | 5 | 30.478 | 8 |
| 2.5e-5 | 10 | 30.475 | 10 |
| 5e-5 | 5 | 30.469 | 10 |
| 2.5e-5 | 5 | 30.424 | 8 |

**The whole grid spans only 0.08 dB**, and the top 5 entries sit within 0.01 dB of each
other -- the pre-registered tie threshold. Applying the tie-break rule as written
(smaller `lr_head_multiplier` first, then prefer `lr=5e-5`) over that band: `hm=20` and
`hm=10` both appear in the band, `hm=10` is smaller, and among `hm=10` entries
(`lr=5e-5`: 30.499, `lr=1e-4`: 30.495) `lr=5e-5` wins.

**Winner: `lr=5e-5`, `lr_head_multiplier=10` -- the hyperparameters every prior INSAT
run already used.** The search does not find a better setting; it confirms the
inherited one was already sitting at (or indistinguishably near) the top of this grid.

## Test confirmation (one shot, as pre-registered)

The winning combination's checkpoint (`checkpoints/insat_hparam_lr5.0e-05_hm10_s1337/best.pt`
-- a fresh retrain under identical hyperparameters to the committed `insat_v3` checkpoint,
not the same weights) scored on `insat_v3`'s test split, methods `model,farneback`:

| category | n | metric | this run | insat_v3 (committed) | delta |
|---|---:|---|---:|---:|---:|
| overall | 386 | PSNR (dB) | 30.183 | 30.162 | +0.021 |
| convective | 328 | PSNR (dB) | 29.652 | 29.626 | +0.025 |
| stratiform | 49 | PSNR (dB) | 33.231 | 33.234 | -0.003 |
| clear | 9 | PSNR (dB) | 32.974 | 32.958 | +0.016 |

Farneback's numbers are identical between the two runs (29.793 dB overall both times --
it is not retrained, so this is also a sanity check that the test split itself is
byte-identical across runs, which it is).

**These deltas are indistinguishable from retraining noise.** Two runs with identical
hyperparameters, identical seed, identical split produced PSNR differences of
+0.02 to +0.03 dB (and -0.003 dB for stratiform) -- about the same size as the spread
between adjacent points in the grid above. That is the honest ceiling on what this
search, or any single-seed retrain, can resolve: real hyperparameter effects would need
to clear this noise floor to be distinguishable from it, and none of the 8 alternative
combinations did on validation, let alone on test.

## Conclusion

**The INSAT fine-tune recipe inherited from GOES (`lr=5e-5`, `lr_head_multiplier=10`,
10 epochs) was already a reasonable operating point for this sensor -- this search did
not find anything that beats it.** This closes the open question from
`docs/insat-hparam-search-preregistration.md` honestly: not every search finds an
improvement, and reporting "the default already looks fine" is the correct outcome when
that is what 9 runs plus one confirmation show.

## Honesty notes

- **Single seed for every grid point**, per the pre-registration -- this searched for a
  reasonable setting, it did not replicate one. If a future multi-seed effort wanted to
  revisit `lr_head_multiplier` specifically, the top band (`hm=10` or `hm=20`) would be
  the place to look, not because either clearly wins here, but because `hm=5` is the one
  setting that consistently trails the other two across every `lr` value in the grid
  (30.424, 30.469, 30.478 vs its paired `hm=10`/`hm=20` runs) -- the one directional
  signal visible in otherwise flat data.
- **The grid is coarse** (half/1x/2x around the inherited values) and does not rule out
  a better setting outside this range, or on an axis not swept here (e.g. `epochs`,
  `tile_size`, `batch_size`).
- **The 0.08 dB grid spread and ~0.02-0.03 dB retrain noise are both small relative to
  the +0.37 dB margin over Farneback** documented in `docs/insat-stratified-split-result.md`
  -- hyperparameter choice inside this range is a minor lever next to the model-vs-classical-flow
  question this project has already answered with much larger, replicated margins.
