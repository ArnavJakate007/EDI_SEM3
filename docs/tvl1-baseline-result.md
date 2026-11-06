# TV-L1 baseline result: a real negative, not a convenient one

Closes the P1 gap identified in the 2026-10-26 Phase 1 audit (no TV-L1 baseline
existed anywhere in the repo, despite it being the flow estimator used by the two
nearest published architectures -- WR-Net arXiv:2303.04405, FastRIFE
arXiv:2105.13482). Scored with `scripts/score_tvl1_baseline.py` on the exact same 356
frozen confirmatory test triplets (10 held-out mesoscale days) used for H1'/H2'/H4'.

## Correctness check, before trusting the result

linear and Farneback were re-scored in the same run as a cross-check: both must
reproduce the already-committed `h1prime` reports exactly, since nothing about
re-running deterministic, checkpoint-independent baseline code should change them.

**Farneback mean MAE: 0.9486 K in both the new run and the original committed report,
n=356 in both.** Exact match. The triplet reconstruction is confirmed correct, so the
TV-L1 number sits on the same footing as every other number in this comparison.

## Result

| method | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|
| linear | 1.5748 | 2.7407 | 35.978 | 0.8929 |
| **Farneback** | **0.9486** | **1.6608** | **39.851** | **0.9571** |
| **TV-L1** | **1.8699** | **3.4690** | **33.990** | **0.8657** |

**TV-L1 (skimage default parameters: attachment=15, tightness=0.3, num_warp=5,
num_iter=10) is worse than both Farneback AND linear blending on this data.** It is
not a near-miss -- its PSNR is below linear's, and its MAE is roughly double
Farneback's.

## What this does and does not establish

**Does not establish:** "TV-L1 cannot work on geostationary IR." Only
scikit-image's default-parameter TV-L1 was tested. WR-Net's own implementation
(GPU-accelerated, parameters unknown/untested here) may differ substantially, and TV-L1
is sensitive to its tightness/attachment tuning. No parameter sweep was run -- doing
one is the obvious follow-up if TV-L1 is to be ruled in or out rather than left as
"untuned default performed badly."

**Does establish:** at default settings, this project's existing choice of Farneback
as its classical-flow baseline was not an arbitrary or weak pick -- it beats the
alternative classical estimator from the nearest published work by a wide margin on
this exact confirmatory test set. This makes the project's H2' result (classical
Farneback beats the learned RAFT-lite initializer) read, if anything, more
conservatively: the classical baseline it's compared against is itself a reasonably
strong one, not a strawman.

## Honesty note

This is reported as a negative result for TV-L1 because that is what the measurement
shows, not because a stronger result was expected or hoped for. No parameter was
tuned, no triplet was excluded, and the baseline-selection code (`BASELINES` dict,
`KNOWN_METHODS`) was audited and tested (incl. a confirmed-to-fail-without-the-fix CLI
regression test) before this number was ever produced.

## Next step, if pursued

A small tightness/attachment parameter sweep (3x3 grid, ~2 min total on CPU, same
frozen triplets) would tell whether default TV-L1 was simply mistuned or whether the
gap is structural. Not run yet -- flagging as open rather than assuming either answer.
