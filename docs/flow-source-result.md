# Classical flow beats the learned initialiser, and beats Farneback

> **RETRACTED, 2026-10-24.** Every number in the table below was measured through a
> leaking evaluator: `sattsr evaluate` built its scoring triplets from the whole cache
> with no split, and 53 of the 60 scored triplets (88%) were frames the model had
> trained on. The baselines do not train, so theirs are unaffected and the model's rows
> are inflated by an unknown amount.
>
> Re-measured on held-out frames, the margin over Farneback is **+0.51 to +0.62 dB**
> rather than +0.70 dB. The *ordering* -- classical flow above the learned initialiser,
> and above Farneback -- is unchanged, and is independently supported by the
> three-seed paired comparison in `docs/multiseed-result.md`, which was never scored
> through this path.
>
> The table is kept rather than deleted so the retraction is auditable. Do not cite it.
> See `docs/evaluation-audit.md` for the full account, and note that the corrected
> figures are **validation** evidence: no test-split number exists yet, because every
> checkpoint on disk was trained under the superseded two-way split.

Three arms trained from the same seed on the same GOES-19 cache, differing only in
where the initial flow comes from, then scored on identical samples by the `evaluate`
command against both baselines.

## Result

| arm | PSNR | vs Farneback | RMSE | FSIM | CSI |
|---|---|---|---|---|---|
| curriculum (classical + gap widths) | 40.21 | +0.78 | 1.484 K | 0.9520 | 0.9178 |
| classical | 40.13 | +0.70 | 1.497 K | 0.9542 | 0.9164 |
| raft (learned, previous default) | 39.27 | -0.16 | 1.653 K | 0.9467 | 0.9004 |
| farneback baseline | 39.43 | — | 1.620 K | 0.9452 | 0.8920 |
| linear baseline | 33.89 | — | 3.080 K | 0.9049 | 0.7790 |

n = 60 samples, one seed, GOES-19 only.

**Replacing the learned RAFT-lite initialiser with classical dense flow is worth
+0.94 dB** over the learned arm, and turns a 0.16 dB deficit against the Farneback
baseline into a 0.70 dB lead. The model now wins on every metric reported, not only
FSIM. Against the project's historical figure of -0.33 dB versus Farneback, the swing
is about 1.03 dB.

This reproduces WR-Net's finding on a different platform. They report that PWC-Net and
FlowNet "did not work in weather observation satellites" and measure TV-L1 warp-only
beating a fully-learned Super SloMo variant by 0.93 dB on GK2A IR. Two independent
observations of the same ordering, on two different geostationary sensors, is as strong
as this thin literature offers.

## What the curriculum did not show

The curriculum arm is nominally best on PSNR, RMSE and CSI, but **+0.08 dB over the
classical arm is not a result** at this sample size and seed count, and it is well
below the +0.30 dB transfer the VFI literature anchor predicts. It is reported as
indistinguishable, not as a gain.

Its first measurement was worse than that: an apparent 35.24 dB against the classical
arm's 39.31 dB, which looked like a 4 dB collapse. That was an artefact of the
experiment design, not the curriculum. Adding gap widths to the training config also
added them to the **validation** split, so the curriculum arm was being scored on 747
samples spanning 20/40/60-minute gaps while the others saw 259 samples at 20 minutes.
Validation had already been made curriculum-free so the curve would not track a moving
population within a run; that fix did not cover the population differing *between*
configs. The numbers above come from the `evaluate` path, which builds 20-minute
triplets from the cadence regardless of curriculum settings, so all three arms face
the same test set.

## Limits

Single seed, 60 samples, one sensor, and the model selection used a validation split
drawn from the same days. These are not paper-grade numbers and must not be reused as
such; the multi-seed, week-blocked, scaled re-run exists for that. What they establish
is a direction strong enough to build on, not a figure to publish.

## Four bugs found while getting here

Each would have produced a plausible wrong number rather than an error, and each was
caught by a test or by a smoke run on real data rather than by inspection.

1. The flow scaled brightness to bytes by a fixed range, so a tile occupying a small
   part of the normalised scale quantised to a handful of grey levels and the flow
   collapsed to zero.
2. The training step dropped the dataset's `flow_pair`, so a classical-configured model
   would have trained with the learned estimator -- inverting the comparison.
3. Inference did the same, leaving a classical model, which has no flow network at all,
   running with zero flow initialisation.
4. Scan-time jitter of a few seconds split three nominal gap widths into 36, so the
   curriculum's first epoch exposed a single training sample out of 5,829.
