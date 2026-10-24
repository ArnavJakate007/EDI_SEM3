# Pre-registration: which of SATTSR's components earns its keep?

Written 2026-10-25, before any component-ablation arm is trained. These are A4-A6 of the
execution plan, committed to early and then dropped from the work lists without being
reported as dropped; they answer the question a reviewer asks first.

## What is already known

- **Flow source** (H2): classical flow beats the learned RAFT-lite initialiser on test,
  every seed, every metric.
- **IFNet capacity** (`docs/ifnet-ablation-result.md`): width, depth and scales can each
  be cut with a non-inferior result on validation.
- **Refiner depth**: deeper versus shallow, +0.12 dB, not separable. Depth, not presence,
  was tested.

## Arms

One change each against A0 (`clean_classical_s{seed}`), built from A0's stored effective
config with a script asserting nothing else differs, three seeds, 40 epochs, each seed's
frozen split.

| arm | change | requires |
|---|---|---|
| **A4 no refiner** | the refinement residual is switched off; the prediction is IFNet's fused frame | a `use_refine` model knob, default on |
| **A5 no radiometric loss** | `loss.w_radiometric` 0.05 -> 0 | config only |
| **A6 no SSIM loss** | `loss.w_ssim` 0.25 -> 0 | config only |

The A4 knob is a change to `src/` and is made only after H1' has run, because the
confirmatory test imports that code. Before any A4 run it must reproduce A0 exactly at
its default -- strict load of the existing checkpoints and bit-identical outputs against
the pre-change code -- as `ifnet_blocks` was.

## Evaluation and rule: the IFNet ablation's, unchanged

Validation only; `last.pt` primary; the same 160 validation triplets per seed; d = arm
MAE minus A0 MAE; delta = 25% of A0's MAE margin over Farneback on those triplets;
superior / non-inferior / inferior / inconclusive as defined there, judged by the same
`analyse_samples`.

A0's existing validation reports (`reports/ifnet/val_A0_s*.json`) are reused **only if**
a model-only re-score of A0 under the post-knob code reproduces them to within 1e-6 K on
every triplet. Otherwise A0 is scored afresh.

## How the verdicts read here

The reading is inverted relative to IFNet, because the question is different:

- **inferior** -- removing the component hurts: **it earns its keep**;
- **non-inferior** -- it can be removed at this data scale: **it is dead weight here**;
- **superior** -- the model is better without it: **it is actively harmful here**.

All three are reportable. "The radiometric loss contributes nothing measurable" is as
useful to a reader as "the refiner is essential".

## Stated in advance

- This data scale only, as for IFNet; re-tested on the mesoscale archive before any
  conclusion is generalised.
- Order: after H1' and the calibration re-run. Nine runs, about 4.2 hours, then model-only
  evaluation.
