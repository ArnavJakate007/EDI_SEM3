# Calibrated per-pixel uncertainty for frame interpolation

Scored on 59,062,500 pixels from 60 held-out triplets, where the middle frame is a
real observation the model never saw, so its error is ground truth rather than a
proxy. Model: the classical-flow architecture with the variance head, trained by
Gaussian NLL (`w_nll = 1.0`, `w_recon = 0`).

The surveyed VFI literature reports no reliability diagram, no expected calibration
error and no NLL-as-calibration anywhere. Uncertainty-aware interpolation exists;
evaluating whether the uncertainty is honest does not appear to.

## Result

| | calibration error | z-spread | verdict |
|---|---|---|---|
| all pixels | **0.125 K** | **1.036** | calibrated |
| convective (<235 K) | 0.172 K | 1.127 | slightly overconfident |

z-spread is the standard deviation of error divided by its own predicted sigma: 1.0
is honest, above 1 means the model under-claims its error, below 1 means it
over-claims. Calibration error is the population-weighted gap between claimed sigma
and observed RMS error, in kelvin, with the sign discarded so the two failure
directions cannot cancel.

### Reliability, all pixels

| predicted sigma (K) | observed RMS error (K) | n |
|---|---|---|
| 0.156 | 0.130 | 11,812,500 |
| 0.336 | 0.356 | 5,906,249 |
| 0.535 | 0.596 | 5,906,249 |
| 0.732 | 0.806 | 5,906,252 |
| 0.922 | 1.010 | 5,906,250 |
| 1.135 | 1.234 | 5,906,243 |
| 1.413 | 1.535 | 5,906,256 |
| 1.815 | 2.005 | 5,906,247 |
| 2.905 | 3.455 | 5,906,254 |

Overall RMSE 1.484 K; mean predicted sigma 1.011 K.

## The bug this found, and why it was invisible

The first run scored **0.628 K calibration error and 0.642 z-spread** -- timid, and
its reliability diagram collapsed to 2 bins where 10 were requested. That collapse is
what prompted a closer look rather than a report.

The predicted sigma was saturated at its own floor: p0 through p75 were all exactly
1.666 K and 82% of pixels sat within 1% of the median. That number is
`exp(_LOG_VAR_MIN / 2) x (bt_max - bt_min) = exp(-9.0/2) x 150 K`. The error the model
actually makes on easy pixels is 1.03 K, so the head was forbidden from claiming an
honest small sigma and pinned against the bound. The timid verdict was arithmetic,
not learning.

The bound is expressed in normalised log-variance, where -9.0 reads as a harmless
`exp(-9) ~ 1e-4`. In kelvin it is 1.67 K, larger than most of the errors being made.
Lowering it to -14.0 puts the floor at 0.137 K, below anything the sensor resolves.

The regression test asserts the floor **in kelvin**, where the bug was visible, not in
normalised units where it was not.

| | floor -9.0 | floor -14.0 |
|---|---|---|
| calibration error | 0.628 K | **0.125 K** |
| z-spread | 0.642 | **1.036** |
| populated bins (of 10) | 2 | 9 |
| pixels within 1% of median sigma | 81.9% | 0.9% |

Worth recording: even while clamped, the head ranked correctly -- 3.26 K of real error
in its high bin against 1.03 K in its low bin, a 3.2x separation. The clamp was
spoiling the absolute calibration of a ranking that already worked, which is precisely
the failure a reliability diagram catches and a single error score does not.

## What is still wrong

On convective pixels the model is slightly overconfident (z-spread 1.127), and the
miscalibration concentrates where it matters most. The hardest convective bin claims
2.654 K and makes 3.722 K of error -- under-claiming by about 1 K on exactly the
pixels a forecaster would be checking. The same pattern is visible but milder in the
all-pixel table, whose top bin claims 2.905 K against 3.455 K observed.

So the headline figure is honest for the scene as a whole and optimistic for deep
convection. Any downstream use that thresholds on uncertainty should know that.

## Cost

~~Training on pure NLL costs frame quality: 39.19 dB against the classical arm's
40.13 dB on the same validation split, about 0.94 dB.~~ **Withdrawn, 2026-10-25.** The
40.13 dB figure is not a validation-split number: it is the classical arm's score from
the `evaluate` path before the leak fix, which scored 53 of 60 triplets the model had
trained on (`docs/evaluation-audit.md`). Comparing it with this document's 39.19 dB
compares a held-out score with a mostly-trained-on one, so the 0.94 dB cost is not a
measurement. The cost of NLL training is unknown until both arms are scored on the same
held-out triplets.

The calibration figures themselves stand as **validation evidence**: the script that
produced them scored `build_datasets(cfg)`'s validation split (verified against its
source), not the leaking path. Two limits remain. The model is a pre-0aabb0a checkpoint
with a 6-channel refiner, which current code cannot load, so the result cannot be
re-scored -- re-establishing it on a clean test split needs the variance head retrained.
And it rests on the old two-way split, where validation also chose the checkpoint.

## Limits

60 triplets, one seed, GOES-19 only, and the model was selected on a validation split
drawn from the same days. Not paper-grade; the multi-seed, week-blocked re-run exists
for that.
