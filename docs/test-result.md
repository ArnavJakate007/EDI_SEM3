# Test-split result: the first number in this project measured on data nothing chose

Pre-registered in `docs/test-split-preregistration.md` before any arm was scored, and
analysed by `scripts/paired_seeds.py`, which was validated on planted effects before it
saw these reports. Full tables: `docs/test-result-tables.md`.

## Design, as run

- Six arms, `{classical, raft} x {1337, 2024, 7}`, each trained on its seed's train
  blocks and selected on its seed's validation blocks. No arm saw its test blocks.
- Each seed has its own frozen test split; within a seed both arms scored the
  **identical 160 triplets** (verified per sample: same timestamps, same baseline
  scores to the last digit, equal sample digests). Splits: 160 of 468, 374 and 450.
- Checkpoint hashes in every report match the pre-scoring audit. All arms 40/40
  epochs, 7-channel refiner, one loss configuration.

## Verdicts against the pre-registered rules

| hypothesis | rule | result |
|---|---|---|
| **H1** model beats Farneback, in kelvin | MAE *and* RMSE interval clear of zero, >= 2 of 3 seeds | **REJECTED** -- 1 of 3 |
| **H2** classical flow beats learned RAFT-lite | all 3 per-seed PSNR deltas > 0, mean > +0.3 dB | **ACCEPTED** -- mean +1.24 dB |
| **H3** direction per week | reported, no threshold | 7/8, 8/8, 7/8 weeks on MAE |

### H1 -- rejected

| seed | MAE margin (K) | RMSE margin (K) | PSNR margin (dB) |
|---|---|---|---|
| 1337 | +0.081 [+0.066, +0.095] | +0.111 [+0.099, +0.121] | +0.599 [+0.513, +0.662] |
| 2024 | -0.060 [-0.252, +0.089] | -0.181 [-0.580, +0.121] | +0.295 [-0.070, +0.594] |
| 7 | +0.007 [-0.144, +0.071] | -0.049 [-0.321, +0.104] | +0.564 [+0.325, +0.690] |

Positive means the model is better. Intervals: percentile block bootstrap over 8 ISO
weeks -- indicative spreads, not calibrated 95% intervals.

**Had PSNR been the primary metric, this would have been reported as a success**: two
of three seeds clear zero on PSNR, and the third is positive. The choice of MAE in
kelvin, fixed in advance because PSNR on a 150 K range reads larger than it is, is what
decided the verdict. That is the scenario pre-registration exists for.

### H2 -- accepted

| seed | MAE (K) | RMSE (K) | PSNR (dB) | weeks won |
|---|---|---|---|---|
| 1337 | +0.118 | +0.225 | +1.167 | 8/8 |
| 2024 | +0.123 | +0.218 | +0.895 | 8/8 |
| 7 | +0.144 | +0.290 | +1.654 | 8/8 |

Every per-seed interval on every metric excludes zero. The learned RAFT-lite arm is
**worse than plain Farneback in every seed on every metric** and wins 0 of 8 weeks
against it. Sign test across seeds: 3/3 positive, p = 0.25 -- three seeds cannot do
better, and the strength of this result lies in the per-seed consistency, not in a
p-value.

What H2 does not establish: whether classical flow is better, or merely tolerates small
data better. The raft arm carries 430,730 more parameters and was trained on
1,331-1,449 triplets, depending on the seed's split. These two readings make different predictions on a larger archive, and the
one-minute mesoscale archive is the test of them.

## Why H1 failed -- post-hoc diagnostic, nothing selected on it

In **22 of 24 (seed, week) pairs** the model beats Farneback on MAE by +0.05 to
+0.11 K. In the other two it loses by ~0.47 K, and each of those losses is one to three
individual triplets with **7-13 K MAE** where Farneback made 1-4 K.

Every such triplet contains a degraded frame: 65-91% finite, with unphysically warm
pixels up to 329.6 K. Only 6 of the archive's 2,385 frames are below 95% finite, and
all six are at 04-05 UTC in April or September. That pattern fits equinox eclipse and
midnight stray light at GOES-East; it is a hypothesis, because DQF flags were not kept
in the cache.

The two seeds that lost did not lose because their models are worse. On the 8 triplets
of 2025-W37 that both seeds' test sets contain, the seed-2024 and seed-7 models agree to
within 0.002 K and both beat Farneback. Seed 7's subsample included the degraded
04:20 triplet; seed 2024's did not.

### The cause was a protocol deviation

The pre-registration required identical inputs for every method. On missing data, the
run did not deliver that: `normalize_bt` maps NaN to 0.0 -- 180 K, colder than any
cloud top -- on the model path, while Farneback fills missing pixels with the field
mean. A region missing from one input reached the model, and only the model, as an
ultra-cold cloud appearing between frames. Training never showed it this case: the
dataset masks missing pixels jointly in all three frames.

Established causally on **validation** triplets of seed 1337, not on any test split:
degraded triplets fell from 4.1-11.5 K MAE under the 180 K fill to 0.89-3.56 K under the
field-mean fill, against Farneback's 0.92-3.60 K. Clean triplets were identical.

## What this result supports

**Supported.** A learned flow initialiser is worse than classical flow for geostationary
IR interpolation at this data scale -- consistently, decisively, on held-out weeks, and
replicating WR-Net's claim on a second sensor.

**Supported, with its boundary stated.** On complete frames, SATTSR beats Farneback by a
small, steady margin (~0.05-0.11 K MAE in 22 of 24 seed-weeks). This is a post-hoc
reading of the diagnostic, not the pre-registered test.

**Not supported.** "SATTSR beats Farneback in kelvin" as a confirmatory claim. H1 was
rejected as run. The protocol-corrected re-analysis pre-registered in the addendum is
secondary by construction, and the confirmatory H1 belongs to the one-minute archive's
untouched test split.

**New, and worth reporting in its own right.** An interpolator's handling of missing
data decides its worst case. Frames with any missing pixel are rare -- 12 of 2,385,
0.50% of this archive; 6 of them below 95% finite -- and seasonal, and on them the
comparison inverted. An evaluation that drops them, or a pipeline that sentinel-fills
them, would never have shown it.

## Secondary analysis: protocol-corrected, not confirmatory

Pre-registered in the addendum to `docs/test-split-preregistration.md` before it ran.
Same six checkpoints, same 160 triplets per arm, same rules, same analysis script; the
only change is that missing pixels reach the model as they reach the baselines.
Tables: `docs/test-result-secondary-tables.md`.

### Integrity check: VALID

By the rule written before the re-score finished (`scripts/compare_rescore.py`):

- every triplet with complete frames reproduces the original run to within ~1e-6 K
  per arm (tolerance 1e-3 K) -- GPU floating-point noise;
- every baseline score is bit-identical;
- only triplets with a missing input pixel changed, as predicted: 7.383 -> 1.284 K,
  8.912 -> 2.848 K, 12.390 -> 3.227 K, 12.792 -> 3.365 K among them.

Two details strengthen it. A triplet whose *target* frame is 77% finite but whose two
inputs are complete (2025-09-10 04:30) did not change at all, which is exactly the
fix's scope -- it touches inputs, nothing else. And a triplet with only 3% of one input
missing (2025-02-05 01:30) fell from 2.276 to 0.761 K: the 180 K sentinel did damage
at small gap sizes too, not only on the severely degraded frames.

### Result

| hypothesis | primary (as run) | secondary (protocol-corrected) |
|---|---|---|
| **H1** | REJECTED, 1 of 3 seeds | **3 of 3 seeds pass** |
| H1 MAE margin, K | +0.081 / -0.060 / +0.007 | +0.081 / +0.073 / +0.076 |
| H1 RMSE margin, K | +0.111 / -0.181 / -0.049 | +0.111 / +0.106 / +0.117 |
| H3 weeks won on MAE | 8/8, 7/8, 7/8 | 8/8, 8/8, 8/8 |
| **H2** mean PSNR delta | +1.238 dB, accepted | +1.232 dB, accepted |

Seeds listed 1337 / 2024 / 7. Seed 1337 is identical in both columns because none of
its 160 test triplets has a missing input pixel.

Under the protocol as specified, the classical model beats Farneback in kelvin in every
seed and every one of the 24 seed-weeks, by 0.073-0.081 K MAE -- 7.6-9.6% of
Farneback's own error of 0.79-0.96 K -- and +0.5 to +0.7 dB PSNR. Small, and consistent.

### How to read the two columns together

The primary verdict stands: H1 was rejected as run, and that is the record. The
secondary column says why, and is the better estimate of the method -- but it was
reached by looking for a defect after a disappointing result, which is precisely the
path that inflates false positives even when, as here, the defect is real and its fix
was chosen by the protocol's own rule. It is therefore not confirmatory.

The confirmatory test of H1 is the one-minute mesoscale archive's own test split:
data no one has scored, a protocol now free of the deviation, pre-registered before it
is touched. If H1 holds there, the claim is established; if not, this column was the
optimistic one.
