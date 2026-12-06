# Pre-registration: does the calibration result replicate under the clean protocol?

Written 2026-10-25, before any variance-head model has been trained on current code.

## Why

`docs/calibration-result.md` reports calibration error **0.125 K** and z-spread
**1.036** -- one of the project's two candidate novel contributions, since the surveyed
interpolation literature evaluates no calibration at all. It stands as validation
evidence, but on terms that cannot carry a paper: one seed, the old two-way split
(validation also chose the checkpoint), 60 triplets, and a pre-0aabb0a checkpoint with a
6-channel refiner that current code cannot load. It cannot be re-scored; it has to be
re-earned.

## Arms

`var_s{1337,2024,7}`: each seed's A0 effective config (read from
`clean_classical_s{seed}/best.pt`, as the IFNet sweep did) with exactly three fields
changed, the original's settings: `model.variance_head = true`, `loss.w_nll = 1.0`,
`loss.w_recon = 0.0`. Current code, 40 epochs, each seed's frozen stratified split. A
script asserts no other field differs; an arm whose train/test split digests differ
from its A0 is excluded.

## Evaluation: the 10-minute test split

The same 160 test triplets per seed that H1 scored. Neither the variance arms nor any
choice about them has touched that split. For each triplet: predicted frame and
variance at the triplet's own t; sigma = sqrt(variance) in kelvin; error = prediction
minus truth. Pixels finite in prediction, sigma and truth only.

Every fourth pixel in each direction -- a fixed, data-blind 1/16 subsample, about 10
million pixels per seed -- because holding all ~157 million in memory is not needed for
a calibration statistic. `reliability_bins` (equal-count), `calibration_error`,
`z_scores` from `sattsr.infer.validation`, unchanged.

## Rule, fixed now

**Calibrated** in a seed if z-spread lies in **[0.90, 1.10]** and calibration error is
below **0.20 K**, all pixels. **The result replicates** if at least 2 of 3 seeds are
calibrated.

The band comes from the original's own labels: 1.036 was reported as calibrated and
1.127 as "slightly overconfident", so its implicit boundary sat near 1.10; 0.20 K is
about 20% of the original's mean predicted sigma (1.011 K). Both are fixed before a
replication value exists, so they cannot be tailored to one.

Reported without thresholds:

- **the convective stratum** (truth < 235 K), where the original was already slightly
  overconfident (1.127);
- **the clean-input subset** -- triplets whose three frames are 100% finite -- because
  the variance head was never shown a degraded input in training, and the 10-minute
  test split contains four triplets that have one;
- **the cost of NLL training, measured properly**: each variance arm against its A0 on
  identical test triplets, paired MAE and PSNR. This replaces the 0.94 dB withdrawn
  because it compared against a leaked number.

## Stated in advance

- Another question asked of the 10-minute test split, beside H1 and H2. No choice about
  the variance arms depends on that split, and the multiplicity is stated, not
  corrected.
- If it fails to replicate, the calibration contribution is withdrawn from the paper's
  claims, not re-run until it passes.
- Order: after H1', when the GPU is free. Three runs, about 1.5 hours, then evaluation.
